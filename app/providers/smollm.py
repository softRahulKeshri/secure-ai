"""SmolLM2: a small model that runs inside our own server. Free per message, good for simple questions."""

import logging
import threading

from app.core.config import get_settings
from app.providers.base import ProviderError, ProviderResult

logger = logging.getLogger(__name__)

WAIT_SECONDS = 30  # how long a request waits for its turn before giving up


class SmolLMProvider:
    def __init__(self) -> None:
        self._model = None
        self._tokenizer = None
        self._load_lock = threading.Lock()  # load the model only once, even if two requests arrive together
        self._run_lock = threading.Lock()   # one answer at a time: the CPU is shared

    def generate(self, system_prompt: str, messages: list[dict[str, str]]) -> ProviderResult:
        settings = get_settings()
        try:
            tokenizer, model = self._load(settings.small_model_id)
            import torch

            inputs = tokenizer.apply_chat_template(
                [{"role": "system", "content": system_prompt}, *messages],
                add_generation_prompt=True, return_tensors="pt", return_dict=True,
            )
            prompt_tokens = inputs["input_ids"].shape[1]
            if not self._run_lock.acquire(timeout=WAIT_SECONDS):
                raise ProviderError("small model busy")
            try:
                with torch.inference_mode():  # no training: faster, less memory
                    output = model.generate(
                        **inputs,
                        max_new_tokens=settings.small_model_max_new_tokens,
                        do_sample=False,  # same question, same answer
                    )
            finally:
                self._run_lock.release()
            answer_ids = output[0][prompt_tokens:]  # drop the prompt part
            text = tokenizer.decode(answer_ids, skip_special_tokens=True).strip()
        except ProviderError:
            raise
        except Exception as exc:  # missing library, out of memory, ...: let the caller fall back
            raise ProviderError(f"small model failed: {type(exc).__name__}") from exc
        if not text:
            raise ProviderError("small model gave an empty answer")
        return ProviderResult(text, settings.small_model_id.split("/")[-1], prompt_tokens, len(answer_ids))

    def _load(self, model_id: str):
        with self._load_lock:
            if self._model is None:
                # Imported here, so the app starts fast and works without these big libraries
                from transformers import AutoModelForCausalLM, AutoTokenizer

                logger.info("Loading %s (first use only)", model_id)
                self._tokenizer = AutoTokenizer.from_pretrained(model_id)
                self._model = AutoModelForCausalLM.from_pretrained(model_id)
                self._model.eval()
            return self._tokenizer, self._model