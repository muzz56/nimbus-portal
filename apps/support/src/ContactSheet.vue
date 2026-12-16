<script setup lang="ts">
import { CircleAlert, CircleCheck, MessageCircle, Phone, X } from '@lucide/vue';
import { ref, watch } from 'vue';
import { useRemoteContext } from './context';

const props = defineProps<{ open: boolean; phone: string | null; loading: boolean }>();
const emit = defineEmits<{ close: [] }>();
const ctx = useRemoteContext();

const dialog = ref<HTMLDialogElement | null>(null);
const topic = ref('Billing');
const phone = ref('');
const formatPhone = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw;
};
// Prefilled from the profile or the line (the shared Apollo cache), still editable.
watch(
  () => props.phone,
  (p) => {
    if (p && !phone.value) phone.value = formatPhone(p);
  },
  { immediate: true },
);
const window_ = ref('This afternoon');
const sending = ref(false);
const error = ref<string | null>(null);
const confirmation = ref<string | null>(null);

// Native <dialog> + showModal(): focus trap, Escape and inert page come from the browser.
watch(
  () => props.open,
  (open) => {
    const el = dialog.value;
    if (!el) return;
    if (open && !el.open) {
      confirmation.value = null;
      error.value = null;
      el.showModal();
    }
    if (!open && el.open) el.close();
  },
);

async function submit() {
  error.value = null;
  if (phone.value.replace(/\D/g, '').length < 10) {
    error.value = 'Enter a 10-digit phone number.';
    return;
  }
  sending.value = true;
  // Demo only: the Nimbus API has no callback endpoint, so this is confirmed locally and nothing is sent.
  await new Promise((r) => setTimeout(r, 400));
  confirmation.value = `We’ll call ${phone.value} ${window_.value.toLowerCase()} about ${topic.value.toLowerCase()}. (Demo: no call will be made.)`;
  ctx.value.bus.emit('toast', { message: 'Callback booked.', tone: 'success' });
  sending.value = false;
}
</script>

<template>
  <dialog ref="dialog" class="nui-dialog" aria-labelledby="sup-contact-title" aria-describedby="sup-contact-desc" @close="emit('close')" @click.self="emit('close')">
    <div class="nui-dialog__panel">
      <header class="nui-dialog__head">
        <div>
          <h2 id="sup-contact-title">Contact us</h2>
          <p id="sup-contact-desc" class="nui-dialog__desc">Call or chat now, or pick a time and we’ll ring you.</p>
        </div>
        <button type="button" class="nui-icon-btn" aria-label="Close" @click="emit('close')">
          <X :size="20" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </header>

      <div class="nui-dialog__body">
        <ul class="sup-ways">
          <li><span class="sup-tile" aria-hidden="true"><Phone :size="18" :stroke-width="1.75" /></span><span><strong>Call 611</strong><span>From your Nimbus phone, 8am to 10pm</span></span></li>
          <li><span class="sup-tile" aria-hidden="true"><MessageCircle :size="18" :stroke-width="1.75" /></span><span><strong>Chat in the app</strong><span>About a 2 minute wait right now</span></span></li>
        </ul>

        <div v-if="confirmation" class="nui-notice nui-notice--ok" role="status">
          <span class="nui-notice__icon"><CircleCheck :size="20" :stroke-width="1.75" aria-hidden="true" /></span>
          <div class="nui-notice__text">
            <p class="nui-notice__title">Callback booked</p>
            <div class="nui-notice__body">{{ confirmation }}</div>
          </div>
        </div>

        <form v-else id="sup-callback" class="sup-form" novalidate @submit.prevent="submit">
          <h3>Or we’ll call you</h3>
          <div class="nui-field">
            <label for="sup-topic">Topic</label>
            <select id="sup-topic" v-model="topic" class="nui-select">
              <option>Billing</option>
              <option>Plan or add-ons</option>
              <option>Device or eSIM</option>
              <option>Network or coverage</option>
            </select>
          </div>
          <div class="nui-field" :class="{ 'nui-field--error': error }">
            <label for="sup-phone">Phone number</label>
            <input id="sup-phone" v-model="phone" type="tel" autocomplete="tel" :aria-invalid="error ? 'true' : undefined" :aria-describedby="error ? 'sup-phone-err' : undefined" />
            <span v-if="error" id="sup-phone-err" class="nui-field__error"><CircleAlert :size="14" :stroke-width="2" aria-hidden="true" />{{ error }}</span>
          </div>
          <fieldset class="sup-windows">
            <legend>When?</legend>
            <label v-for="w in ['This afternoon', 'This evening', 'Tomorrow morning']" :key="w" class="sup-window">
              <input v-model="window_" type="radio" name="sup-window" :value="w" />
              {{ w }}
            </label>
          </fieldset>
        </form>
      </div>
      <footer class="nui-dialog__foot">
        <template v-if="confirmation">
          <button type="button" class="nui-btn nui-btn--secondary nui-btn--md" @click="emit('close')">Done</button>
        </template>
        <template v-else>
          <button type="button" class="nui-btn nui-btn--secondary nui-btn--md" @click="emit('close')">Cancel</button>
          <button type="submit" form="sup-callback" class="nui-btn nui-btn--primary nui-btn--md" :disabled="sending" :aria-busy="sending || undefined">
            {{ sending ? 'Booking…' : 'Book callback' }}
          </button>
        </template>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
.sup-tile { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--nb-radius-sm); background: var(--nb-raised); color: var(--nb-muted); }
.sup-ways { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--nb-space-3); }
.sup-ways li { display: flex; gap: 12px; align-items: center; }
.sup-ways li > span:last-child { display: grid; gap: 1px; }
.sup-ways strong { font: var(--nb-text-ui); font-weight: 600; }
.sup-ways li > span:last-child > span { font: var(--nb-text-small); color: var(--nb-muted); }
.sup-form { display: grid; gap: var(--nb-space-4); padding-top: var(--nb-space-5); border-top: 1px solid var(--nb-line); }
.sup-form h3 { margin: 0; font: var(--nb-text-h3); }
.sup-windows { border: 0; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.sup-windows legend { font: var(--nb-text-small); font-weight: 600; margin-bottom: 8px; padding: 0; }
.sup-window { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; border-radius: var(--nb-radius-pill); border: 1px solid var(--nb-line-strong); cursor: pointer; font: var(--nb-text-small); transition: border-color var(--nb-dur-fast) var(--nb-ease-out); }
.sup-window:hover { border-color: var(--nb-muted); }
.sup-window:has(input:checked) { border-color: var(--nb-ink); box-shadow: inset 0 0 0 1px var(--nb-ink); }
.sup-window:has(input:focus-visible) { box-shadow: var(--nb-focus-ring); }
.sup-window input { accent-color: var(--nb-brand); margin: 0; }
@media (prefers-reduced-motion: reduce) { .sup-window { transition: none; } }
</style>
