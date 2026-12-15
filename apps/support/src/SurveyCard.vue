<script setup lang="ts">
import { CircleAlert, CircleCheck } from '@lucide/vue';
import { ref } from 'vue';
const KEY = 'nimbus.support.survey';
const rating = ref<number | null>(null);
const comment = ref('');
const sending = ref(false);
const error = ref<string | null>(null);
const thanks = ref<string | null>(null);
const labels = ['Very hard', 'Hard', 'Okay', 'Easy', 'Very easy'];

async function submit() {
  if (!rating.value) {
    error.value = 'Pick a rating first.';
    return;
  }
  error.value = null;
  sending.value = true;
  // Demo only: answers stay in this browser. A real build would post them to an analytics service.
  try {
    localStorage.setItem(KEY, JSON.stringify({ rating: rating.value, comment: comment.value || null, at: new Date().toISOString() }));
  } catch {
    /* storage can be full or blocked; the thank-you still shows */
  }
  thanks.value = rating.value >= 4 ? 'Thanks. Glad it was easy.' : 'Thanks. We’ll use this to make help easier to find.';
  sending.value = false;
}
</script>

<template>
  <section class="nui-card" aria-labelledby="sup-survey-title">
    <header class="nui-card__head">
      <div class="nui-card__titles">
        <p class="nui-card__eyebrow">Takes 30 seconds</p>
        <h2 id="sup-survey-title" class="nui-card__title">How easy was it to find help today?</h2>
      </div>
    </header>
    <div v-if="thanks" class="nui-notice nui-notice--ok" role="status">
      <span class="nui-notice__icon"><CircleCheck :size="20" :stroke-width="1.75" aria-hidden="true" /></span>
      <div class="nui-notice__text"><p class="nui-notice__title">{{ thanks }}</p></div>
    </div>
    <form v-else class="sup-survey" novalidate @submit.prevent="submit">
      <fieldset class="sup-scale" :aria-describedby="error ? 'sup-survey-err' : undefined">
        <legend class="sup-sr">Rating from 1, very hard, to 5, very easy</legend>
        <label v-for="(label, i) in labels" :key="label" class="sup-rate" :class="{ 'is-on': rating === i + 1 }" :title="label">
          <input v-model="rating" type="radio" name="sup-rating" :value="i + 1" :aria-label="`${i + 1}, ${label}`" />
          <span class="sup-rate__n" aria-hidden="true">{{ i + 1 }}</span>
        </label>
      </fieldset>
      <p class="sup-scale__ends" aria-hidden="true"><span>Very hard</span><span>Very easy</span></p>
      <div class="nui-field">
        <label for="sup-comment">Anything we could do better? <span class="sup-opt">Optional</span></label>
        <textarea id="sup-comment" v-model="comment" rows="3" maxlength="500" class="nui-textarea" />
      </div>
      <p v-if="error" id="sup-survey-err" class="nui-field__error" role="alert"><CircleAlert :size="14" :stroke-width="2" aria-hidden="true" />{{ error }}</p>
      <div>
        <button type="submit" class="nui-btn nui-btn--secondary nui-btn--md" :disabled="sending">{{ sending ? 'Sending…' : 'Send feedback' }}</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.sup-survey { display: grid; gap: var(--nb-space-4); }
.sup-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
.sup-scale { border: 0; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.sup-rate { position: relative; display: grid; place-items: center; min-height: 48px; border-radius: var(--nb-radius-sm); border: 1px solid var(--nb-line-strong); cursor: pointer; transition: border-color var(--nb-dur-fast) var(--nb-ease-out), background-color var(--nb-dur-fast) var(--nb-ease-out); }
.sup-rate:hover { border-color: var(--nb-muted); }
.sup-rate input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
.sup-rate:has(input:focus-visible) { box-shadow: var(--nb-focus-ring); }
.sup-rate.is-on { border-color: var(--nb-ink); background: var(--nb-ink); color: var(--nb-bg); }
.sup-rate__n { font: 700 var(--nb-size-h3)/1 var(--nb-font-display); font-variant-numeric: tabular-nums; }
.sup-scale__ends { display: flex; justify-content: space-between; margin: -8px 0 0; font: var(--nb-text-caption); font-weight: 400; color: var(--nb-muted); }
.sup-opt { font-weight: 400; color: var(--nb-subtle); margin-left: 4px; }
@media (prefers-reduced-motion: reduce) { .sup-rate { transition: none; } }
</style>
