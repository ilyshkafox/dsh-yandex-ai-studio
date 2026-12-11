window.__ModuleLoader__.load({
  id: 'dsh-yandex-ai-studio',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // Locale namespace for this plugin's UI copy. The dictionaries live in
    // locale/<lang>.json, are served by the host half through
    // /ai-studio/locales, and are registered in the DSH locale service below;
    // the slot declaration then hands every render the `t` seat for this
    // namespace, so the panel follows the DSH language (Settings → General →
    // Language) and re-renders live on a language switch.
    const NS = 'yandex-ai-studio';

    // Component-local styles for the folder dropdown options, rendered as a
    // <style> element so unmounting removes them (per the UI-plugin rules). Only
    // --dsw-alias-* theme tokens are referenced. Hover / keyboard-active /
    // selected states live here as CSS so a React re-render (the state poll)
    // never wipes a highlight the way direct style mutation did.
    const FOLDER_MENU_CSS = [
      '.yc-folder-opt{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:6px;cursor:pointer;font-size:12px;color:var(--dsw-alias-label-primary);background:transparent}',
      ".yc-folder-opt[aria-selected='true']{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}",
      '.yc-folder-opt:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}',
      ".yc-folder-opt[data-active='true']{background:color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent)}",
    ].join('');

    // The locale service points <html lang> at the active locale; reuse it so
    // reset times render with the DSH language's date format, not just the
    // browser's.
    const fmtReset = (seconds) => {
      if (!seconds) return '';
      return new Date(seconds * 1000).toLocaleString(
        (typeof document !== 'undefined' && document.documentElement.lang) || undefined,
        { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' },
      );
    };

    const windowLabel = (t, windowSeconds) => {
      if (!windowSeconds) return '';
      if (windowSeconds <= 6 * 3600) return t('window5h');
      if (windowSeconds <= 8 * 86400) return t('windowWeek');
      return t('windowHours', { hours: Math.round(windowSeconds / 3600) });
    };

    const rowStyle = {
      display: 'flex', alignItems: 'center', gap: 6, width: '100%',
      fontSize: 11, lineHeight: 1.2, boxSizing: 'border-box',
    };

    function LimitRow({ title, limit, t }) {
      if (!limit) return null;
      const used = Math.max(0, Math.min(100, Number(limit.usedPercent) || 0));
      const remaining = Math.max(0, Math.round((100 - used) * 10) / 10);
      const reset = fmtReset(limit.resetAt);
      // Remaining-amount colors: red below 10%, yellow 10–50%, green above.
      const barColor = remaining < 10 ? '#d9534f' : remaining < 50 ? '#d29922' : '#3fb950';
      // When the quota is exhausted (0% left), fill the whole track with red.
      const exhausted = remaining <= 0;
      return h('div', { style: rowStyle },
        h('span', { style: { minWidth: 44, opacity: 0.75 } }, title),
        h('div', {
          style: { flex: 1, minWidth: 20, height: 4, borderRadius: 2, background: 'color-mix(in srgb, currentColor 18%, transparent)', overflow: 'hidden' },
        }, h('div', { style: { width: `${exhausted ? 100 : remaining}%`, height: '100%', borderRadius: 2, background: barColor } })),
        h('span', {
          title: t('remainingTitle', { remaining, used }),
          style: { minWidth: 28, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: barColor },
        }, `${remaining}%`),
        h('span', {
          title: reset ? t('resetTitle', { reset }) : t('resetUnknown'),
          'aria-label': reset ? t('resetTitle', { reset }) : t('resetUnknown'),
          style: { cursor: 'help', opacity: 0.65, fontSize: 12 },
        }, 'ⓘ'));
    }

    function Panel(props) {
      const wide = props && props.wide;
      // The `t` seat is synthesized by the slot renderer from the entry's
      // `locale` declaration; the defensive fallback keeps the panel usable
      // (with raw keys) in a composition without the locale service.
      const t = props && typeof props.t === 'function' ? props.t : (key) => key;
      const [view, setView] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [folderDraft, setFolderDraft] = React.useState('');
      const [picking, setPicking] = React.useState(false);
      // Folder errors hold a locale key (or ''), never a pre-rendered string,
      // so they follow a language switch like every other copy.
      const [folderError, setFolderError] = React.useState('');
      // Custom folder dropdown state. The menu is drawn inside the panel (never
      // appended to document.body, per the UI plugin rules); folderMenuUp flips
      // it above the trigger when the footer leaves no room below.
      const [folderMenuOpen, setFolderMenuOpen] = React.useState(false);
      const [folderMenuUp, setFolderMenuUp] = React.useState(false);
      const [folderActive, setFolderActive] = React.useState(-1);
      const folderTriggerRef = React.useRef(null);
      const folderListRef = React.useRef(null);
      const poll = React.useRef(null);
      const sawPending = React.useRef(false);
      const wasLoggedIn = React.useRef(false);

      // Host errors arrive as { key, params } (translated here in the active
      // DSH language) or { text } (technical messages, verbatim).
      const errorLine = (error) => {
        if (!error) return null;
        const text = error.key ? t(error.key, error.params) : String(error.text || '');
        return text
          ? h('div', { style: { fontSize: 10, color: '#d9534f', wordBreak: 'break-word' } }, text)
          : null;
      };

      // Stop the login poll when the panel unmounts.
      React.useEffect(() => () => {
        if (poll.current) clearInterval(poll.current);
      }, []);

      const load = React.useCallback(async () => {
        try {
          const response = await fetch('/ai-studio/state', { cache: 'no-store' });
          setView(await response.json());
        } catch {}
      }, []);

      React.useEffect(() => { load(); }, [load]);

      const needLimits = !!(view && view.loggedIn && !view.limits);

      React.useEffect(() => {
        const delay = needLimits ? 3000 : 60_000;
        const timer = setInterval(load, delay);
        return () => clearInterval(timer);
      }, [needLimits, load]);

      const startPolling = () => {
        setBusy(true);
        sawPending.current = false;
        wasLoggedIn.current = !!(view && view.loggedIn);
        if (poll.current) clearInterval(poll.current);
        const started = Date.now();
        poll.current = setInterval(async () => {
          await load();
          if (Date.now() - started > 10 * 60_000) { clearInterval(poll.current); setBusy(false); }
        }, 2000);
      };

      // Stop the fast poll when the login attempt is over. From a signed-out
      // state a successful login flips `loggedIn`; from the needsReauth state we
      // were already "logged in", so there we rely on the pending session
      // appearing and then resolving. Checking `!view.pending` alone would clear
      // the poll instantly on click, before the new tab has registered the session.
      React.useEffect(() => {
        if (!busy || !view) return;
        if (view.pending) sawPending.current = true;
        if ((!wasLoggedIn.current && view.loggedIn) || (sawPending.current && !view.pending)) {
          if (poll.current) clearInterval(poll.current);
          setBusy(false);
        }
      }, [busy, view]);

      // The panel stays mounted across logout/re-login, so clear any half-used
      // folder picker state when the session goes away — otherwise a stale draft
      // or an open picker could resurface after signing back in.
      React.useEffect(() => {
        if (view && !view.loggedIn) {
          setPicking(false);
          setFolderDraft('');
          setFolderError('');
          setFolderMenuOpen(false);
        }
      }, [view && view.loggedIn]);

      // Dismiss the folder menu on Escape, and whenever the picker closes, so a
      // keyboard user can bail out and no orphaned menu outlives the panel state.
      React.useEffect(() => {
        if (!folderMenuOpen) return undefined;
        const onKey = (event) => {
          if (event.key === 'Escape') { event.stopPropagation(); setFolderMenuOpen(false); }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
      }, [folderMenuOpen]);
      React.useEffect(() => { if (!picking) setFolderMenuOpen(false); }, [picking]);
      // Move focus into the listbox when the menu opens so the arrow / Enter /
      // Escape keys reach it; closing returns focus to the trigger.
      React.useEffect(() => {
        if (folderMenuOpen && folderListRef.current) folderListRef.current.focus();
      }, [folderMenuOpen]);

      const logout = async () => {
        try { await fetch('/ai-studio/logout', { method: 'POST' }); } catch {}
        await load();
      };

      // One path for applying a folder (typed id or dropdown choice) so the two
      // controls cannot drift apart; the ref guard stops a double-click or a
      // repeated Enter from firing duplicate POSTs that interleave with load().
      const folderSaving = React.useRef(false);
      const applyFolder = async (id) => {
        if (!id || folderSaving.current) return;
        folderSaving.current = true;
        try {
          const response = await fetch('/ai-studio/folder', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ folderId: id }),
          });
          if (!response.ok) {
            setFolderError('folderSaveFailed');
            await load();
            return;
          }
          setFolderError('');
          setFolderDraft('');
          await load();
          setPicking(false);
        } catch {
          setFolderError('networkError');
          await load();
        } finally {
          folderSaving.current = false;
        }
      };
      const saveFolder = () => {
        const folder = folderDraft.trim();
        if (!folder) return;
        if (!/^[\w-]{5,64}$/.test(folder)) {
          setFolderError('folderInvalid');
          return;
        }
        return applyFolder(folder);
      };

      const buttonStyle = {
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
        width: '100%', height: 32, padding: '0 10px', boxSizing: 'border-box',
        border: '1px solid color-mix(in srgb, currentColor 22%, transparent)',
        borderRadius: 8, background: 'transparent', color: 'inherit', textDecoration: 'none',
        font: 'inherit', fontSize: 12, cursor: 'pointer',
      };

      const openLogin = () => {
        // Electron blocks window.open / target=_blank, so the HOST opens the
        // system browser (in the existing instance when one is running). We only
        // trigger it and poll for the result. If the host endpoint fails, stop
        // polling instead of leaving the button stuck on the waiting label for
        // the whole window.
        startPolling();
        // The OAuth callback page opens outside DSH, so it cannot read the DSH
        // locale service; hand the active language (<html lang>, set by the
        // locale service) to the host so the callback renders in the same
        // language as the panel.
        let locale = '';
        try { locale = (document.documentElement.lang || '').split('-')[0]; } catch {}
        fetch('/ai-studio/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ locale }),
        }).catch(() => {
          if (poll.current) clearInterval(poll.current);
          setBusy(false);
        });
      };

      if (!wide) {
        // Icon-only trigger: the red Yandex «Я» marks it as the Yandex
        // sign-in, the full label lives in the tooltip.
        return h('button', {
          type: 'button',
          style: { ...buttonStyle, width: 32, height: 30, padding: 0 },
          title: 'AI Studio — Yandex', onClick: openLogin, 'aria-label': 'AI Studio — Yandex',
        }, h('span', {
          style: { fontSize: 15, lineHeight: 1, fontWeight: 700, color: '#fc3f1d' },
        }, 'Я'));
      }

      const shell = (children) => h('div', {
        style: { width: '100%', boxSizing: 'border-box', padding: '4px 8px 8px', display: 'flex', flexDirection: 'column', gap: 6 },
      }, children);

      if (!view || !view.loggedIn) {
        const control = h('button', {
          type: 'button', style: buttonStyle, onClick: openLogin,
        }, busy ? t('waitingLogin') : t('signIn'));
        return shell([
          control,
          errorLine(view && view.error),
        ]);
      }

      const name = (view.account && (view.account.name || view.account.login || view.account.email)) || t('yandexFallback');
      const sub = (view.account && (view.account.org || view.account.email || view.account.login)) || '';
      const avatar = (view.account && view.account.avatar) || '';
      const initial = (name.trim().charAt(0) || '?').toUpperCase();
      const limits = view.limits;
      const folders = view.folders || [];
      const currentFolder = folders.find((f) => f.id === view.folderId);
      const currentFolderName = currentFolder ? (currentFolder.name || currentFolder.id) : (view.folderId || '');

      // Icon-only button — the narrow panel has no room for text labels. The svg
      // children are stroked with currentColor, like the logout icon.
      const iconButton = (onClick, title, ...children) => h('button', {
        type: 'button', onClick, title, 'aria-label': title,
        style: {
          flex: '0 0 auto', border: 0, background: 'transparent', color: 'inherit',
          opacity: 0.7, cursor: 'pointer', padding: 2, display: 'inline-flex', alignItems: 'center',
        },
      }, h('svg', {
        width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      }, ...children));

      const columnStyle = { display: 'flex', flexDirection: 'column', gap: 4, width: '100%' };

      const closeFolderMenu = () => {
        setFolderMenuOpen(false);
        if (folderTriggerRef.current) folderTriggerRef.current.focus();
      };
      // Folder dropdown open/close. Placement is decided from the trigger's live
      // rect: open upward when the footer leaves less room below than above.
      const toggleFolderMenu = () => {
        if (folderMenuOpen) { closeFolderMenu(); return; }
        const el = folderTriggerRef.current;
        if (el) {
          const r = el.getBoundingClientRect();
          const below = window.innerHeight - r.bottom;
          setFolderMenuUp(below < 220 && r.top > below);
        }
        // Start the keyboard highlight on the current folder (or the first one).
        const sel = folders.findIndex((f) => f.id === view.folderId);
        setFolderActive(sel >= 0 ? sel : 0);
        setFolderMenuOpen(true);
      };
      const chooseFolder = (id) => { closeFolderMenu(); applyFolder(id); };
      // Keyboard nav while the listbox holds focus (it takes focus on open):
      // arrows / Home / End move the highlight, Enter / Space choose, Escape or
      // Tab close and return focus to the trigger.
      const onFolderMenuKeyDown = (event) => {
        const n = folders.length;
        if (event.key === 'ArrowDown') { event.preventDefault(); setFolderActive((i) => (i + 1) % n); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setFolderActive((i) => (i - 1 + n) % n); }
        else if (event.key === 'Home') { event.preventDefault(); setFolderActive(0); }
        else if (event.key === 'End') { event.preventDefault(); setFolderActive(n - 1); }
        else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (folders[folderActive]) chooseFolder(folders[folderActive].id); }
        else if (event.key === 'Escape') { event.preventDefault(); closeFolderMenu(); }
        else if (event.key === 'Tab') { closeFolderMenu(); }
      };

      // Folder picker: a dropdown of folder names plus a manual id field, so the
      // list never blocks typing an id by hand. Choosing from the dropdown applies
      // right away; the ✓ button applies a typed id; ✕ cancels and keeps the
      // current folder (shown only when a folder is already set).
      const folderPicker = h('div', { style: columnStyle },
        folders.length >= 1
          ? h('div', { style: { position: 'relative', width: '100%' } },
              h('style', null, FOLDER_MENU_CSS),
              h('button', {
                ref: folderTriggerRef,
                type: 'button',
                onClick: toggleFolderMenu,
                onKeyDown: (event) => {
                  // Closed: Down/Up open the list (Enter/Space already activate the
                  // button). Open: focus is in the listbox, which handles its keys.
                  if (!folderMenuOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                    event.preventDefault();
                    toggleFolderMenu();
                  }
                },
                'aria-haspopup': 'listbox',
                'aria-expanded': folderMenuOpen,
                'aria-controls': folderMenuOpen ? 'yc-folder-listbox' : undefined,
                style: {
                  display: 'flex', alignItems: 'center', gap: 6, width: '100%', height: 24,
                  padding: '0 6px', boxSizing: 'border-box', textAlign: 'left',
                  border: '1px solid color-mix(in srgb, currentColor 22%, transparent)', borderRadius: 6,
                  background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 11, cursor: 'pointer',
                },
              },
                h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                  currentFolderName || t('chooseFolder')),
                h('svg', {
                  width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
                  strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
                  style: { flex: '0 0 auto', opacity: 0.6, transform: folderMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s ease' },
                }, h('polyline', { points: '6 9 12 15 18 9' }))),
              folderMenuOpen
                ? h(React.Fragment, null,
                    h('div', { onClick: closeFolderMenu, style: { position: 'fixed', inset: 0, zIndex: 1000 } }),
                    h('div', {
                      id: 'yc-folder-listbox',
                      ref: folderListRef,
                      role: 'listbox',
                      'aria-label': t('folders'),
                      'aria-activedescendant': folders[folderActive] ? `yc-folder-opt-${folderActive}` : undefined,
                      tabIndex: -1,
                      onKeyDown: onFolderMenuKeyDown,
                      style: {
                        position: 'absolute', left: 0, right: 0, zIndex: 1001,
                        ...(folderMenuUp ? { bottom: '100%', marginBottom: 4 } : { top: '100%', marginTop: 4 }),
                        boxSizing: 'border-box', padding: 4, maxHeight: 220, overflowY: 'auto',
                        borderRadius: 8, border: '1px solid var(--dsw-alias-border-l2)',
                        background: 'var(--dsw-alias-bg-layer-2)', outline: 'none',
                      },
                    },
                      ...folders.map((f, index) => h('div', {
                        key: f.id,
                        id: `yc-folder-opt-${index}`,
                        className: 'yc-folder-opt',
                        role: 'option',
                        'aria-selected': f.id === view.folderId,
                        'data-active': folderActive === index,
                        onClick: () => chooseFolder(f.id),
                      },
                        h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, f.name || f.id),
                        f.id === view.folderId
                          ? h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flex: '0 0 auto' } },
                              h('polyline', { points: '20 6 9 17 4 12' }))
                          : null))))
                : null)
          : null,
        h('div', { style: { display: 'flex', gap: 4, width: '100%', alignItems: 'center' } },
          h('input', {
            value: folderDraft,
            onChange: (event) => { setFolderDraft(event.target.value); setFolderError(''); },
            onKeyDown: (event) => { if (event.key === 'Enter') saveFolder(); },
            placeholder: 'folder-id',
            style: {
              flex: 1, minWidth: 0, height: 24, padding: '0 6px', boxSizing: 'border-box',
              border: '1px solid color-mix(in srgb, currentColor 22%, transparent)', borderRadius: 6,
              background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 11,
            },
          }),
          iconButton(saveFolder, t('apply'), h('polyline', { points: '20 6 9 17 4 12' })),
          view.folderId
            ? iconButton(() => { setPicking(false); setFolderDraft(''); setFolderError(''); }, t('cancel'),
                h('line', { x1: 18, y1: 6, x2: 6, y2: 18 }),
                h('line', { x1: 6, y1: 6, x2: 18, y2: 18 }))
            : null),
        folderError
          ? h('div', { style: { fontSize: 10, color: '#d9534f', wordBreak: 'break-word' } }, t(folderError))
          : null);

      // Current-folder row; the pencil opens (or closes) the picker.
      const folderRow = h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, width: '100%', fontSize: 11 } },
        h('span', {
          title: view.folderId,
          style: {
            flex: 1, minWidth: 0, opacity: 0.75, overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          },
        }, t('folderRow', { folder: currentFolderName })),
        iconButton(() => { setFolderError(''); setPicking((p) => !p); }, t('changeFolder'),
          h('path', { d: 'M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z' })));

      const folderControl = view.needsFolder
        ? folderPicker
        : (picking ? h('div', { style: columnStyle }, folderRow, folderPicker) : folderRow);

      // The limits endpoint rejected the stored sign-in token (401); only a
      // fresh sign-in can replace it. Offer a re-login button; the plugin never
      // re-authenticates on its own.
      if (view.needsReauth) {
        return shell([
          h('div', { style: { fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, name),
          h('div', { style: { fontSize: 10, color: '#d29922', wordBreak: 'break-word' } }, t('reauthNotice')),
          h('button', { type: 'button', style: buttonStyle, onClick: openLogin },
            busy ? t('waitingLogin') : t('refresh')),
          errorLine(view.error),
        ]);
      }

      return shell([
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, width: '100%', boxSizing: 'border-box' } },
          h('div', {
            style: {
              width: 28, height: 28, borderRadius: '50%', flex: '0 0 auto', overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: '#1f6feb', color: '#fff', fontSize: 13, fontWeight: 600,
            },
          }, avatar
            ? h('img', { src: avatar, alt: '', style: { width: 28, height: 28, objectFit: 'cover', display: 'block' } })
            : initial),
          h('div', { style: { minWidth: 0, flex: 1 } },
            h('div', { style: { fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, name),
            sub ? h('div', { style: { fontSize: 10, opacity: 0.6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, sub) : null),
          h('button', {
            type: 'button', onClick: logout, title: t('logout'), 'aria-label': t('logout'),
            style: {
              border: 0, background: 'transparent', color: 'inherit', opacity: 0.7, cursor: 'pointer',
              padding: 2, flex: '0 0 auto', marginLeft: 'auto', display: 'inline-flex', alignItems: 'center',
            },
          }, h('svg', {
            width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
            strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
          },
          h('path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }),
          h('polyline', { points: '16 17 21 12 16 7' }),
          h('line', { x1: 21, y1: 12, x2: 9, y2: 12 })))),
        folderControl,
        limits && limits.primary ? h(LimitRow, { title: windowLabel(t, limits.primary.windowSeconds), limit: limits.primary, t }) : null,
        limits && limits.secondary ? h(LimitRow, { title: windowLabel(t, limits.secondary.windowSeconds), limit: limits.secondary, t }) : null,
        !limits ? h('div', { style: { fontSize: 10, opacity: 0.6 } }, t('limitsLoading')) : null,
        errorLine(view.error),
      ]);
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        // Load this plugin's dictionaries from the host (locale/<lang>.json via
        // /ai-studio/locales) and register them in the DSH locale service under
        // the NS namespace. Registration bumps the locale revision, so the
        // mounted panel picks the dictionaries up without a remount. Cold-start
        // retries cover the host endpoint mounting after this plugin.
        ctx.effect(() => {
          let disposed = false;
          const disposers = [];
          (async () => {
            for (let attempt = 0; attempt < 5 && !disposed; attempt += 1) {
              try {
                const response = await fetch('/ai-studio/locales', { cache: 'no-store' });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const body = await response.json();
                const locales = body && body.locales;
                if (!locales || typeof locales !== 'object') throw new Error('no dictionaries in response');
                if (disposed) return;
                for (const [localeId, dict] of Object.entries(locales)) {
                  if (!dict || typeof dict !== 'object') continue;
                  disposers.push(ctx.locale.register(NS, localeId, dict));
                }
                return;
              } catch (error) {
                if (attempt === 4) console.warn('yandex-ai-studio: locale dictionaries failed to load:', error);
                await new Promise((resolve) => { setTimeout(resolve, 1000); });
              }
            }
          })();
          return () => {
            disposed = true;
            for (const dispose of disposers) { try { dispose(); } catch {} }
          };
        }, 'yandex-ai-studio: locale dictionaries');
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: 'yandex-ai-studio', order: -10, label: 'AI Studio',
          locale: NS,
        }, Panel));
      },
    };
  },
});