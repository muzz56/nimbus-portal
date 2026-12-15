<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import ContactSheet from './ContactSheet.vue';
import { useRemoteContext } from './context';
import { SUPPORT_PROFILE, type SupportProfile } from './queries';
import SurveyCard from './SurveyCard.vue';
import { HELP_TOPICS, type HelpTopic } from './topics';

const ctx = useRemoteContext();
const summary = computed(() => ctx.value.view === 'summary');

const profile = ref<SupportProfile['me']>(null);
const loading = ref(true);
const search = ref(new URLSearchParams(location.search).get('q') ?? '');
const category = ref<string>('All');
const contactOpen = ref(false);

async function load() {
  loading.value = true;
  try {
    // Same Apollo Client as every React remote: Vue just calls it directly.
    const res = await ctx.value.client.query<SupportProfile>({ query: SUPPORT_PROFILE });
    profile.value = res.data?.me ?? null;
  } catch {
    profile.value = null; // Help still works without it; only the personal touches go away.
  } finally {
    loading.value = false;
  }
}
onMounted(load);

/** Puts the most relevant topics first: billing when a payment is due, setup when there's no line yet. */
const topics = computed<HelpTopic[]>(() => {
  const status = profile.value?.account?.status;
  const hasLine = profile.value?.account?.subscriptions.some((s) => s.status !== 'CANCELLED');
  const first = status === 'PAYMENT_DUE' ? ['declined', 'autopay'] : profile.value && !hasLine ? ['change-plan', 'esim'] : [];
  return [...HELP_TOPICS].sort((a, b) => (first.includes(b.id) ? 1 : 0) - (first.includes(a.id) ? 1 : 0));
});
const paymentDue = computed(() => profile.value?.account?.status === 'PAYMENT_DUE');

const categories = computed(() => ['All', ...new Set(topics.value.map((t) => t.category))]);
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return topics.value.filter(
    (t) => (category.value === 'All' || t.category === category.value) && (!q || `${t.title} ${t.summary}`.toLowerCase().includes(q)),
  );
});
</script>

<template>
  <section v-if="summary" class="nui-card sup-summary" aria-labelledby="sup-summary-title">
    <header class="nui-card__head">
      <div>
        <p class="nui-card__eyebrow">Support · Vue 3</p>
        <h2 id="sup-summary-title" class="nui-card__title">Need a hand?</h2>
      </div>
      <button type="button" class="nui-btn nui-btn--secondary nui-btn--sm" @click="ctx.navigate(ctx.basePath)">All help</button>
    </header>
    <ul class="sup-mini">
      <li v-for="t in topics.slice(0, 3)" :key="t.id">
        <button type="button" class="sup-link" @click="ctx.navigate(`${ctx.basePath}?q=${encodeURIComponent(t.title)}`)">{{ t.title }}</button>
      </li>
    </ul>
  </section>

  <div v-else class="sup">
    <header class="sup-head">
      <div>
        <h1>Support</h1>
        <p class="sup-muted">
          {{ profile ? `Hi ${profile.name.split(' ')[0]}. ` : '' }}Answers, a callback when you want one, and a quick survey.
        </p>
      </div>
      <button type="button" class="nui-btn nui-btn--primary" @click="contactOpen = true">Contact us</button>
    </header>

    <section class="nui-card" aria-labelledby="sup-topics">
      <header class="nui-card__head">
        <h2 id="sup-topics" class="nui-card__title">Help topics</h2>
      </header>
      <div class="nui-field sup-search">
        <label for="sup-search">Search help</label>
        <input id="sup-search" v-model="search" type="search" placeholder="eSIM, roaming, bill…" autocomplete="off" />
      </div>
      <div class="sup-chips" role="group" aria-label="Filter by category">
        <button
          v-for="c in categories"
          :key="c"
          type="button"
          class="sup-chip"
          :aria-pressed="category === c"
          @click="category = c"
        >
          {{ c }}
        </button>
      </div>
      <div v-if="paymentDue" class="nui-notice nui-notice--warn sup-due" role="status">
        <p class="nui-notice__title">A payment is due on your account</p>
        <button type="button" class="nui-btn nui-btn--secondary nui-btn--sm" @click="ctx.navigate('/payments')">Go to Payments</button>
      </div>
      <div class="sup-results">
        <p class="sup-muted sup-count" aria-live="polite">{{ filtered.length }} {{ filtered.length === 1 ? 'topic' : 'topics' }}</p>
        <ul class="sup-topics">
          <li v-for="t in filtered" :key="t.id">
            <details>
              <summary>
                <span class="nui-badge nui-badge--info">{{ t.category }}</span>
                <span>{{ t.title }}</span>
              </summary>
              <p>{{ t.summary }}</p>
              <button type="button" class="nui-btn nui-btn--ghost nui-btn--sm" @click="contactOpen = true">Still stuck? Contact us</button>
            </details>
          </li>
        </ul>
        <p v-if="filtered.length === 0" class="sup-muted">No topics match. Try another word, or contact us.</p>
      </div>
    </section>

    <SurveyCard />
    <ContactSheet :open="contactOpen" :phone="profile?.phone ?? null" :loading="loading" @close="contactOpen = false" />
  </div>
</template>

<style scoped>
.sup { display: grid; gap: var(--n-space-5); }
.sup-head { display: flex; justify-content: space-between; align-items: flex-end; gap: var(--n-space-4); flex-wrap: wrap; }
.sup-head h1 { margin: 0 0 4px; font-size: clamp(1.6rem, 4vw, 2.2rem); }
.sup-head p { margin: 0; }
.sup-muted { color: var(--n-muted); }
.sup-search { margin-bottom: var(--n-space-3); }
.sup-due { margin-bottom: var(--n-space-3); display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.sup-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: var(--n-space-3); }
.sup-chip { min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--n-line); background: transparent; color: var(--n-muted); font: 600 var(--n-text-sm) var(--n-font); cursor: pointer; }
.sup-chip[aria-pressed='true'] { background: var(--n-ok); border-color: var(--n-ok); color: var(--n-on-status); }
.sup-chip:focus-visible, .sup-link:focus-visible, summary:focus-visible { outline: 3px solid var(--n-focus); outline-offset: 2px; }
.sup-count { margin: 0 0 8px; font-size: var(--n-text-sm); }
.sup-topics { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.sup-topics details { border: 1px solid var(--n-line); border-radius: var(--n-radius); background: var(--n-raised); }
.sup-topics summary { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 10px 14px; cursor: pointer; font-weight: 600; list-style: none; border-radius: var(--n-radius); }
.sup-topics summary::-webkit-details-marker { display: none; }
.sup-topics summary::after { content: '+'; margin-left: auto; color: var(--n-muted); font-size: 1.2rem; }
.sup-topics details[open] summary::after { content: '−'; }
.sup-topics p { margin: 0; padding: 0 14px 8px; color: var(--n-muted); }
.sup-topics details .nui-btn { margin: 0 6px 8px; }
.sup-summary { display: grid; align-content: start; }
.sup-mini { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.sup-link { width: 100%; min-height: 44px; padding: 10px 12px; text-align: left; border: 0; border-radius: var(--n-radius); background: var(--n-raised); color: var(--n-ink); font: 600 var(--n-text-sm) var(--n-font); cursor: pointer; }
.sup-link:hover { color: var(--n-accent); }
</style>
