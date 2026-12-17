(() => {
  'use strict';
  const reasons = ['duplicate', 'counterfeit', 'not_working', 'rights_owner', 'other', 'legacy'];
  const statuses = ['all', 'open', 'closed', 'no_violation', 'rejected', 'removed', 'action_taken'];
  const copy = {
    ar: {
      reason: 'السبب', status: 'الحالة', all: 'الكل', loading: 'جاري تحميل البلاغات…', no: 'مفيش بلاغات مطابقة للفلاتر.',
      by: 'المبلّغ', uploader: 'الناشر', people: 'عدد المبلّغين المختلفين', note: 'ملاحظة القرار (للإدارة فقط)',
      heading: 'بلاغات الموارد', intro: 'البلاغ وحده ما بيخفيش المورد ولا بيغيّر حساب الناشر. القرار في إيد الإدارة.',
      submit: 'تأكيد القرار', working: 'جاري حفظ القرار…', cancel: 'إلغاء', review: 'مراجعة البلاغ',
      resourceAction: 'الإجراء على المورد', uploaderAction: 'الإجراء على الناشر', days: 'مدة الإيقاف بالأيام',
      keep: 'سيب المورد زي ما هو', hide: 'إخفاء المورد من المكتبة', none: 'بدون إجراء', warn: 'تنبيه الناشر', suspend: 'إيقاف مؤقت', block: 'حظر الحساب',
      reviewHint: 'لو سيبت المورد زي ما هو ومفيش إجراء على الناشر، البلاغ هيتقفل من غير مخالفة على المورد.',
      emptyNote: 'اكتب ملاحظة من ٣ حروف على الأقل.', failed: 'تعذر حفظ القرار. الملاحظة لسه موجودة، جرّب تاني.',
      listFailed: 'تعذر تحميل البلاغات. جرّب تاني.', stale: 'البلاغ أو المورد اتغيّر. اقفل النافذة وحدّث القائمة قبل اتخاذ قرار.',
      accountRestricted: 'الحساب عليه إيقاف أو حظر بالفعل. راجع حالته من قائمة المستخدمين قبل تغيير الإجراء.',
      retry: 'تحديث القائمة', saved: 'تم تسجيل القرار.', prev: 'السابق', next: 'التالي', total: 'إجمالي البلاغات المطابقة',
      invisible: 'المورد مش منشور', unavailable: 'المورد مش موجود', visible: 'المورد منشور', protectedOwner: 'الإجراء على الحساب غير متاح لهذا الناشر.',
      remove: 'حذف نهائي', removeHelp: 'الحذف نهائي. اكتب اسم المورد بالضبط عشان تأكد.', badTitle: 'الاسم مش مطابق.',
      noDelete: 'الحذف النهائي غير متاح لنوع المورد ده. ممكن تسيبه مخفي.',
      why: { duplicate: 'محتوى مكرر', counterfeit: 'محتوى مغشوش', not_working: 'المورد مش شغال', rights_owner: 'بلاغ من صاحب الحقوق', other: 'سبب آخر', legacy: 'بلاغ قديم' },
      state: { all: 'الكل', open: 'مفتوح', closed: 'كل البلاغات المغلقة', no_violation: 'مغلق بدون إجراء', rejected: 'مرفوض', removed: 'المورد اتخفى', action_taken: 'تم إجراء على الناشر' },
    },
    en: {
      reason: 'Reason', status: 'Status', all: 'All', loading: 'Loading reports…', no: 'No reports match these filters.',
      by: 'Reported by', uploader: 'Uploader', people: 'Distinct reporters', note: 'Private decision note',
      heading: 'Resource reports', intro: 'A report does not hide the resource or affect the uploader’s account. An admin decides what happens.',
      submit: 'Confirm decision', working: 'Saving decision…', cancel: 'Cancel', review: 'Review report',
      resourceAction: 'Resource action', uploaderAction: 'Uploader action', days: 'Days suspended',
      keep: 'Leave resource as is', hide: 'Hide from library', none: 'No action', warn: 'Warn uploader', suspend: 'Suspend temporarily', block: 'Block account',
      reviewHint: 'Leaving the resource as is and taking no action on the uploader closes the report without a finding against the resource.',
      emptyNote: 'Enter a note of at least 3 characters.', failed: 'Could not save the decision. Your note is still here. Try again.',
      listFailed: 'Could not load reports. Try again.', stale: 'The report or resource has changed. Close this dialog and refresh the list before choosing an action.',
      accountRestricted: 'This account is already suspended or blocked. Review its state in Users before changing the action.',
      retry: 'Refresh reports', saved: 'Decision recorded.', prev: 'Previous', next: 'Next', total: 'Matching reports',
      invisible: 'Not published', unavailable: 'Resource unavailable', visible: 'Published', protectedOwner: 'Account actions are unavailable for this uploader.',
      remove: 'Delete permanently', removeHelp: 'This cannot be undone. Type the resource title exactly to confirm.', badTitle: 'The title does not match.',
      noDelete: 'Permanent deletion is not supported for this resource type. You can leave it hidden.',
      why: { duplicate: 'Duplicate content', counterfeit: 'Counterfeit content', not_working: 'The resource does not work', rights_owner: 'Rights owner claim', other: 'Other reason', legacy: 'Legacy report' },
      state: { all: 'All', open: 'Open', closed: 'All closed', no_violation: 'Closed without action', rejected: 'Rejected', removed: 'Resource hidden', action_taken: 'Uploader action taken' },
    },
  };
  const listState = { status: 'open', reason: 'all', offset: 0 };
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = String(text);
    if (cls) node.className = cls;
    return node;
  };
  function btn(text, click, cls = 'btn mini') {
    const b = el('button', text, cls); b.type = 'button'; b.addEventListener('click', click); return b;
  }
  function selectInput(items, selected) {
    const input = el('select', null, 'inp');
    items.forEach(([value, text]) => { const option = el('option', text); option.value = value; input.append(option); });
    input.value = selected;
    return input;
  }
  function label(text, input) { const wrap = el('label', text, 'vk-rp-field'); wrap.append(input); return wrap; }
  function cover(path) {
    if (!path || typeof path !== 'string') return '';
    try {
      if (!path.startsWith('/') && !path.startsWith('https://')) return '';
      const u = new URL(path, location.origin);
      if (u.origin === location.origin && /^\/(?:p\/|api\/vk-cover\?|assets\/)/.test(u.pathname + u.search)) return u.href;
      if (u.hostname === 'vector.internal' && u.pathname === '/api/vk-cover') return u.pathname + u.search;
      if (u.protocol === 'https:' && /^(?:[a-z0-9-]+\.)?(?:githubusercontent\.com|supabase\.co)$/.test(u.hostname)) return u.href;
    } catch (_) { /* No safe cover URL. */ }
    return '';
  }
  function dialog(s, title) {
    const d = el('dialog', null, 'vk-rp-dialog');
    const form = el('form', null, 'vk-rp-form');
    const h = el('h3', title); h.id = 'vk-report-decision-heading'; d.setAttribute('aria-labelledby', h.id);
    const message = el('p', null, 'vk-rp-feedback'); message.setAttribute('role', 'alert');
    const actions = el('div', null, 'tools');
    const cancel = btn(s.cancel, () => d.close(), 'btn');
    const commit = el('button', s.submit, 'btn pr'); commit.type = 'submit';
    actions.append(cancel, commit); d.append(h, form); document.body.append(d);
    let pending = false;
    d.addEventListener('cancel', (event) => { if (pending) event.preventDefault(); });
    d.addEventListener('close', () => d.remove());
    return { d, form, actions, message, commit, busy(value) {
      pending = value; commit.disabled = value; cancel.disabled = value;
      commit.textContent = value ? s.working : s.submit;
    } };
  }
  function mount(root, api) {
    if (!root || root.dataset.bound) return;
    root.dataset.bound = 'true';
    const s = copy[api.lang] || copy.ar;
    const dt = new Intl.DateTimeFormat(api.lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' });
    const nf = new Intl.NumberFormat(api.lang === 'ar' ? 'ar-EG' : 'en');
    const filter = el('div', null, 'vk-rp-filters');
    const status = selectInput(statuses.map(k => [k, s.state[k]]), listState.status);
    const reason = selectInput([['all', s.all], ...reasons.map(k => [k, s.why[k]])], listState.reason);
    const feedback = el('p', null, 'muted'); feedback.setAttribute('role', 'status');
    const rows = el('div', null, 'vk-rp-list');
    filter.append(label(s.status, status), label(s.reason, reason), btn(s.retry, () => load(), 'btn'));
    root.append(el('p', s.intro, 'muted'), filter, feedback, rows);
    status.addEventListener('change', () => { listState.status = status.value; listState.offset = 0; load(); });
    reason.addEventListener('change', () => { listState.reason = reason.value; listState.offset = 0; load(); });
    let generation = 0;
    async function load(notice) {
      const version = ++generation;
      feedback.textContent = notice || s.loading;
      rows.replaceChildren();
      try {
        const result = await api.list({ _status: listState.status, _reason: listState.reason, _offset: listState.offset });
        if (version !== generation || !root.isConnected) return;
        if (!Array.isArray(result?.items)) throw new Error('bad response');
        feedback.textContent = (notice ? notice + ' ' : '') + s.total + ': ' + nf.format(result.total);
        result.items.forEach(item => rows.append(row(item)));
        if (!result.items.length) rows.append(el('p', s.no, 'empty'));
        const pager = el('div', null, 'pager');
        const previous = btn(s.prev, () => { listState.offset -= 25; load(); });
        const next = btn(s.next, () => { listState.offset += 25; load(); });
        previous.disabled = listState.offset <= 0; next.disabled = listState.offset + result.items.length >= result.total;
        pager.append(previous, next); rows.append(pager);
      } catch (_) { if (version === generation && root.isConnected) feedback.textContent = s.listFailed; }
    }
    function row(item) {
      const card = el('article', null, 'vk-rp-card');
      const header = el('div', null, 'vk-rp-head');
      const src = cover(item.preview_path);
      const preview = el('div', 'V', 'vk-rp-cover'); preview.setAttribute('aria-hidden', 'true');
      if (src) {
        const image = el('img'); image.alt = ''; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => { preview.textContent = 'V'; }); image.src = src;
        preview.replaceChildren(image);
      }
      const info = el('div');
      const name = el('strong', item.resource_title || item.target_label); name.dir = 'auto';
      const resourceState = item.resource_status === 'published' ? s.visible : item.resource_status ? s.invisible : s.unavailable;
      const date = new Date(item.created_at);
      const meta = el('div', (isNaN(date.valueOf()) ? '' : dt.format(date) + ' · ') + resourceState, 'muted');
      info.append(name, meta); header.append(preview, info, el('span', s.state[item.status] || item.status, 'pill ' + (item.status === 'open' ? 'p-pen' : 'p-info')));
      const presence = el('div', s.by + ': ' + (item.reporter_name || '—') + ' · ' + s.uploader + ': ' + (item.owner_name || '—') + ' · ' + s.people + ': ' + nf.format(item.reporter_count), 'muted'); presence.dir = 'auto';
      const why = el('p', s.reason + ': ' + (s.why[item.reason] || item.reason), 'vk-rp-why'); why.dir = 'auto';
      card.append(header, presence, why);
      if (item.details) { const details = el('p', item.details, 'vk-rp-details'); details.dir = 'auto'; card.append(details); }
      if (item.resolution_reason) { const note = el('p', s.note + ': ' + item.resolution_reason, 'vk-rp-details muted'); note.dir = 'auto'; card.append(note); }
      const controls = el('div', null, 'tools');
      if (item.status === 'open') controls.append(btn(s.review, () => review(item), 'btn pr mini'));
      if (item.resource_moderation_action === 'hide' && item.resource_status === 'rejected') {
        const supported = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(item.target_id);
        if (supported && item.resource_title) controls.append(btn(s.remove, () => remove(item), 'btn dg mini'));
        else controls.append(el('span', s.noDelete, 'muted'));
      }
      card.append(controls); return card;
    }
    function review(item) {
      const x = dialog(s, s.review + ' · ' + item.target_label);
      const resource = selectInput([['keep', s.keep], ...(item.resource_status === 'published' ? [['hide', s.hide]] : [])], 'keep');
      const uploader = selectInput([['none', s.none], ...(item.can_act_on_owner ? [['warn', s.warn], ['suspend', s.suspend], ['block', s.block]] : [])], 'none');
      const days = el('input', null, 'inp'); days.type = 'number'; days.min = '1'; days.max = '365'; days.value = '3';
      const dayLabel = label(s.days, days); dayLabel.hidden = true;
      uploader.addEventListener('change', () => { dayLabel.hidden = uploader.value !== 'suspend'; });
      const note = el('textarea', null, 'inp'); note.maxLength = 1000; note.minLength = 3; note.required = true; note.rows = 4; note.dir = 'auto';
      x.form.append(el('p', s.reviewHint, 'muted'), label(s.resourceAction, resource), label(s.uploaderAction, uploader));
      if (!item.can_act_on_owner) x.form.append(el('p', s.protectedOwner, 'muted'));
      x.form.append(dayLabel, label(s.note, note), x.message, x.actions);
      let last = '', request = '';
      x.form.addEventListener('submit', async (event) => {
        event.preventDefault(); if (x.commit.disabled) return;
        if (Array.from(note.value.trim()).length < 3) { x.message.textContent = s.emptyNote; note.focus(); return; }
        const draft = { _report: item.id, _resource_action: resource.value, _uploader_action: uploader.value,
          _note: note.value.trim(), _days: uploader.value === 'suspend' ? Number(days.value) : null };
        const key = JSON.stringify(draft); if (last !== key) { last = key; request = api.uuid(); }
        x.busy(true); x.message.textContent = '';
        try { await api.decide({ _request: request, ...draft }); x.d.close(); load(s.saved); }
        catch (e) { x.message.textContent = ['uploader_already_restricted', 'uploader_already_blocked'].includes(e.code) ? s.accountRestricted : e.status === 409 ? s.stale : s.failed; x.busy(false); }
      });
      x.d.showModal();
    }
    function remove(item) {
      const x = dialog(s, s.remove + ' · ' + item.resource_title);
      const typed = el('input', null, 'inp'); typed.required = true; typed.dir = 'auto';
      x.form.append(label(s.removeHelp, typed), x.message, x.actions);
      x.form.addEventListener('submit', async (event) => {
        event.preventDefault(); if (x.commit.disabled) return;
        if (typed.value.trim() !== item.resource_title) { x.message.textContent = s.badTitle; typed.focus(); return; }
        x.busy(true); x.message.textContent = '';
        try { await api.remove(item.target_id); x.d.close(); load(s.saved); }
        catch (_) { x.message.textContent = s.failed; x.busy(false); }
      });
      x.d.showModal();
    }
    load();
  }
  window.VKResourceReports = { mount };
})();
