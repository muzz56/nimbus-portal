<script setup lang="ts">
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
// Prefilled from the customer's profile (the shared Apollo cache), still editable.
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
  <dialog ref="dialog" class="nui-dialog" aria-labelledby="sup-contact-title" @close="emit('close')" @click.self="emit('close')">
    <div class="nui-dialog__panel">
      <header class="nui-dialog__head">
        <h2 id="sup-contact-title">Contact us</h2>
        <button type="button" class="nui-icon-btn" aria-label="Close" @click="emit('close')">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
        </button>
      </header>

      <ul class="sup-ways">
        <li><strong>Call</strong><span>611 from your Nimbus phone · 8am–10pm</span></li>
        <li><strong>Chat</strong><span>In the Nimbus app · about 2 min wait</span></li>
      </ul>

      <div v-if="confirmation" class="nui-notice nui-notice--ok" role="status">
        <div>
          <p class="nui-notice__title">Callback booked</p>
          <div class="nui-notice__body">{{ confirmation }}</div>
        </div>
      </div>

      <form v-else class="sup-form" novalidate @submit.prevent="submit">
        <h3>Or we’ll call you</h3>
        <div class="nui-field">
          <label for="sup-topic">Topic</label>
          <select id="sup-topic" v-model="topic" class="sup-select">
            <option>Billing</option>
            <option>Plan or add-ons</option>
            <option>Device or eSIM</option>
            <option>Network or coverage</option>
          </select>
        </div>
        <div class="nui-field" :class="{ 'nui-field--error': error }">
          <label for="sup-phone">Phone number</label>
          <input id="sup-phone" v-model="phone" type="tel" autocomplete="tel" :aria-invalid="error ? 'true' : undefined" :aria-describedby="error ? 'sup-phone-err' : undefined" />
          <span v-if="error" id="sup-phone-err" class="nui-field__error">{{ error }}</span>
        </div>
        <fieldset class="sup-windows">
          <legend>When?</legend>
          <label v-for="w in ['This afternoon', 'This evening', 'Tomorrow morning']" :key="w" class="sup-window">
            <input v-model="window_" type="radio" name="sup-window" :value="w" />
            {{ w }}
          </label>
        </fieldset>
        <div class="nui-dialog__foot">
          <button type="button" class="nui-btn nui-btn--ghost nui-btn--md" @click="emit('close')">Cancel</button>
          <button type="submit" class="nui-btn nui-btn--primary nui-btn--md" :disabled="sending" :aria-busy="sending || undefined">
            {{ sending ? 'Booking…' : 'Book callback' }}
          </button>
        </div>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
.sup-ways { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.sup-ways li { display: grid; gap: 2px; padding: 10px 12px; border-radius: var(--n-radius); background: var(--n-raised); }
.sup-ways span { color: var(--n-muted); font-size: var(--n-text-sm); }
.sup-form { display: grid; gap: var(--n-space-4); }
.sup-form h3 { margin: 0; font-size: 1rem; }
.sup-select { min-height: 44px; padding: 0 12px; border-radius: var(--n-radius-sm); border: 1px solid var(--n-line); background: var(--n-bg); color: var(--n-ink); font: inherit; }
.sup-select:focus-visible, .sup-window input:focus-visible { outline: 3px solid var(--n-focus); outline-offset: 2px; }
.sup-windows { border: 0; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.sup-windows legend { font-weight: 600; font-size: var(--n-text-sm); margin-bottom: 6px; }
.sup-window { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--n-line); cursor: pointer; font-size: var(--n-text-sm); }
.sup-window input { accent-color: var(--n-accent-strong); }
</style>
