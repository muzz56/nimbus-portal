<script setup lang="ts">
import { ArrowRight, ChevronDown, ChevronRight, Layers, MessageCircle, Phone, Plane, Receipt, Search, SearchX, Signal, Smartphone } from '@lucide/vue';
import { computed, onMounted, ref, type Component } from 'vue';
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

const CATEGORY_ICON: Record<HelpTopic['category'], Component> = { Billing: Receipt, Plans: Layers, Devices: Smartphone, Network: Signal, Travel: Plane };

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
// The contact number on the profile, or the Nimbus line's own number (demo customers on the API have no contact number).
const callbackNumber = computed(
  () => profile.value?.phone ?? profile.value?.account?.subscriptions.find((s) => s.status !== 'CANCELLED')?.phoneNumber ?? null,
);

const categories = computed(() => ['All', ...new Set(topics.value.map((t) => t.category))]);
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return topics.value.filter(
    (t) => (category.value === 'All' || t.category === category.value) && (!q || `${t.title} ${t.summary}`.toLowerCase().includes(q)),
  );
});
const ICON = { size: 18, 'stroke-width': 1.75, 'aria-hidden': 'true' } as const;
</script>

<template>
  <section v-if="summary" class="nui-card nui-card--flush sup-summary" aria-labelledby="sup-summary-title">
    <header class="nui-card__head">
      <div class="nui-card__titles">
        <h2 id="sup-summary-title" class="nui-card__title">Need a hand?</h2>
        <p class="nui-card__desc">{{ paymentDue ? 'Picked for you: billing first' : 'The questions people ask most' }}</p>
      </div>
      <div class="nui-card__action">
        <button type="button" class="nui-btn nui-btn--tertiary nui-btn--sm" @click="ctx.navigate(ctx.basePath)">
          <ArrowRight v-bind="ICON" />All help
        </button>
      </div>
    </header>
    <ul class="sup-mini">
      <li v-for="t in topics.slice(0, 3)" :key="t.id">
        <button type="button" class="sup-link" @click="ctx.navigate(`${ctx.basePath}?q=${encodeURIComponent(t.title)}`)">
          <span class="sup-tile" aria-hidden="true"><component :is="CATEGORY_ICON[t.category]" v-bind="ICON" /></span>
          <span class="sup-link__text">{{ t.title }}</span>
          <ChevronRight v-bind="ICON" class="sup-link__chev" />
        </button>
      </li>
    </ul>
    <p class="sup-summary__foot"><Phone :size="14" :stroke-width="1.75" aria-hidden="true" /> 611 from your Nimbus phone, 8am to 10pm</p>
  </section>

  <div v-else class="sup">
    <header class="nui-page-head">
      <div class="nui-page-head__text">
        <h1>Support</h1>
        <p>{{ profile ? `Hi ${profile.name.split(' ')[0]}. ` : '' }}Answers first, a callback if you’d rather talk.</p>
      </div>
      <div class="nui-page-head__side">
        <button type="button" class="nui-btn nui-btn--primary" @click="contactOpen = true">Contact us</button>
      </div>
    </header>

    <div v-if="paymentDue" class="nui-notice nui-notice--warn" role="status">
      <span class="nui-notice__icon"><Receipt :size="20" :stroke-width="1.75" aria-hidden="true" /></span>
      <div class="nui-notice__text">
        <p class="nui-notice__title">A payment is due on your account</p>
        <div class="nui-notice__body">Billing topics are listed first.</div>
      </div>
      <div class="nui-notice__action">
        <button type="button" class="nui-btn nui-btn--secondary nui-btn--sm" @click="ctx.navigate('/payments')">Go to Payments</button>
      </div>
    </div>

    <div class="sup-layout">
      <section class="nui-card nui-card--flush" aria-labelledby="sup-topics">
        <header class="nui-card__head">
          <div class="nui-card__titles">
            <h2 id="sup-topics" class="nui-card__title">Help topics</h2>
            <p class="nui-card__desc" aria-live="polite">{{ filtered.length }} {{ filtered.length === 1 ? 'topic' : 'topics' }}{{ category !== 'All' ? ` in ${category}` : '' }}</p>
          </div>
        </header>
        <div class="sup-tools">
          <div class="nui-field sup-search">
            <label for="sup-search" class="sup-sr">Search help</label>
            <Search :size="18" :stroke-width="1.75" aria-hidden="true" class="sup-search__icon" />
            <input id="sup-search" v-model="search" type="search" placeholder="Search eSIM, roaming, bill…" autocomplete="off" />
          </div>
          <div class="sup-chips" role="group" aria-label="Filter by category">
            <button v-for="c in categories" :key="c" type="button" class="sup-chip" :aria-pressed="category === c" @click="category = c">
              {{ c }}
            </button>
          </div>
        </div>
        <ul class="sup-topics">
          <li v-for="t in filtered" :key="t.id">
            <details>
              <summary>
                <span class="sup-tile" aria-hidden="true"><component :is="CATEGORY_ICON[t.category]" v-bind="ICON" /></span>
                <span class="sup-topic__text">
                  <span class="sup-topic__title">{{ t.title }}</span>
                  <span class="sup-topic__cat">{{ t.category }}</span>
                </span>
                <ChevronDown v-bind="ICON" class="sup-topic__chev" />
              </summary>
              <div class="sup-topic__body">
                <p>{{ t.summary }}</p>
                <button type="button" class="nui-btn nui-btn--tertiary nui-btn--sm" @click="contactOpen = true">Still stuck? Contact us</button>
              </div>
            </details>
          </li>
        </ul>
        <div v-if="filtered.length === 0" class="nui-empty">
          <span class="nui-empty__icon"><SearchX :size="22" :stroke-width="1.75" aria-hidden="true" /></span>
          <p class="nui-empty__title">Nothing matches “{{ search }}”</p>
          <p class="nui-empty__body">Try a shorter word, pick another category, or ask us directly.</p>
          <button type="button" class="nui-btn nui-btn--secondary nui-btn--sm" @click="search = ''; category = 'All'">Clear search</button>
        </div>
      </section>

      <div class="sup-side">
        <section class="nui-card" aria-labelledby="sup-ways-title">
          <header class="nui-card__head">
            <div class="nui-card__titles">
              <h2 id="sup-ways-title" class="nui-card__title">Talk to a person</h2>
              <p class="nui-card__desc">Usually faster than you’d think</p>
            </div>
          </header>
          <ul class="sup-ways">
            <li>
              <span class="sup-tile" aria-hidden="true"><Phone v-bind="ICON" /></span>
              <span><strong>Call 611</strong><span>From your Nimbus phone, 8am to 10pm</span></span>
            </li>
            <li>
              <span class="sup-tile" aria-hidden="true"><MessageCircle v-bind="ICON" /></span>
              <span><strong>Chat in the app</strong><span>About a 2 minute wait right now</span></span>
            </li>
          </ul>
          <button type="button" class="nui-btn nui-btn--tonal nui-btn--sm sup-ways__cta" @click="contactOpen = true">Book a callback</button>
        </section>
        <SurveyCard />
      </div>
    </div>

    <ContactSheet :open="contactOpen" :phone="callbackNumber" :loading="loading" @close="contactOpen = false" />
  </div>
</template>

<style scoped>
.sup { display: grid; gap: var(--nb-space-5); }
.sup .nui-page-head { margin-bottom: 0; }
.sup-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.sup-layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: var(--nb-space-5); align-items: start; }
.sup-side { display: grid; gap: var(--nb-space-5); }

.sup-tile { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--nb-radius-sm); background: var(--nb-raised); color: var(--nb-muted); }

.sup-tools { display: grid; gap: var(--nb-space-3); padding: 0 var(--nb-space-5) var(--nb-space-4); }
.sup-search { position: relative; }
.sup-search input { padding-left: 42px; }
.sup-search__icon { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--nb-subtle); pointer-events: none; }
.sup-chips { display: flex; flex-wrap: wrap; gap: 8px 6px; }
.sup-chip { min-height: 36px; padding: 0 14px; border-radius: var(--nb-radius-pill); border: 1px solid var(--nb-line-strong); background: transparent; color: var(--nb-muted); font: var(--nb-text-small); font-weight: 500; cursor: pointer; transition: background-color var(--nb-dur-fast) var(--nb-ease-out), color var(--nb-dur-fast) var(--nb-ease-out), border-color var(--nb-dur-fast) var(--nb-ease-out); }
.sup-chip { position: relative; }
.sup-chip::before { content: ''; position: absolute; inset: -4px 0; }
.sup-chip:hover { color: var(--nb-ink); border-color: var(--nb-muted); }
.sup-chip[aria-pressed='true'] { background: var(--nb-ink); border-color: var(--nb-ink); color: var(--nb-bg); }
.sup-chip:focus-visible, .sup-link:focus-visible, summary:focus-visible { outline: none; box-shadow: var(--nb-focus-ring); }

.sup-topics { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--nb-line); }
.sup-topics li + li { border-top: 1px solid var(--nb-line); }
.sup-topics summary { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 10px var(--nb-space-5); cursor: pointer; list-style: none; transition: background-color var(--nb-dur-fast) var(--nb-ease-out); }
.sup-topics summary:hover { background: color-mix(in srgb, var(--nb-raised) 50%, transparent); }
.sup-topics summary::-webkit-details-marker { display: none; }
.sup-topic__text { flex: 1; min-width: 0; display: grid; gap: 1px; }
.sup-topic__title { font: var(--nb-text-ui); font-weight: 600; color: var(--nb-ink); }
.sup-topic__cat { font: var(--nb-text-caption); font-weight: 400; color: var(--nb-muted); }
.sup-topic__chev { color: var(--nb-subtle); transition: transform var(--nb-dur-base) var(--nb-ease-out); }
.sup-topics details[open] .sup-topic__chev { transform: rotate(180deg); }
.sup-topic__body { padding: 0 var(--nb-space-5) var(--nb-space-4) calc(var(--nb-space-5) + 48px); }
.sup-topic__body p { margin: 0 0 var(--nb-space-2); font: var(--nb-text-small); color: var(--nb-muted); max-width: 62ch; }
.sup-topic__body .nui-btn { margin-left: -12px; }

.sup-summary { display: flex; flex-direction: column; }
.sup-mini { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--nb-line); }
.sup-mini li + li { border-top: 1px solid var(--nb-line); }
.sup-link { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 60px; padding: 10px var(--nb-space-5); text-align: left; border: 0; background: transparent; color: var(--nb-ink); font: var(--nb-text-ui); font-weight: 500; cursor: pointer; transition: background-color var(--nb-dur-fast) var(--nb-ease-out); }
.sup-link:hover { background: var(--nb-raised); }
.sup-link__text { flex: 1; min-width: 0; }
.sup-link__chev { color: var(--nb-subtle); transition: transform var(--nb-dur-fast) var(--nb-ease-out); }
.sup-link:hover .sup-link__chev { transform: translateX(2px); color: var(--nb-ink); }
.sup-summary__foot { display: flex; align-items: center; gap: 8px; margin: auto 0 0; padding: 14px var(--nb-space-5); border-top: 1px solid var(--nb-line); font: var(--nb-text-caption); font-weight: 400; color: var(--nb-muted); }

.sup-ways { list-style: none; margin: 0 0 var(--nb-space-4); padding: 0; display: grid; gap: var(--nb-space-4); }
.sup-ways li { display: flex; gap: 12px; align-items: center; }
.sup-ways li > span:last-child { display: grid; gap: 1px; }
.sup-ways strong { font: var(--nb-text-ui); font-weight: 600; }
.sup-ways li > span:last-child > span { font: var(--nb-text-small); color: var(--nb-muted); }
.sup-ways__cta { width: 100%; }

@media (max-width: 1100px) {
  .sup-layout { grid-template-columns: 1fr; }
}
@media (max-width: 560px) {
  .sup-tools { padding-inline: var(--nb-space-4); }
  .sup-topics summary, .sup-link { padding-inline: var(--nb-space-4); }
  .sup-topic__body { padding: 0 var(--nb-space-4) var(--nb-space-4); }
  .sup-summary__foot { padding-inline: var(--nb-space-4); }
}
/* On phones the greeting ("Hi Alex. ") wraps the subtitle to a second line when the profile arrives: reserve it up front. */
@media (max-width: 480px) {
  .sup .nui-page-head p { min-height: 2lh; }
}
@media (prefers-reduced-motion: reduce) {
  .sup-chip, .sup-topics summary, .sup-topic__chev, .sup-link, .sup-link__chev { transition: none; }
}
</style>
