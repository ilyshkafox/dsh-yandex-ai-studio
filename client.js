window.__ModuleLoader__.load({
  id: '@local/dsh-yandex-ai-studio',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const fmtReset = (seconds) => {
      if (!seconds) return '';
      return new Date(seconds * 1000).toLocaleString(undefined, {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
      });
    };

    const windowLabel = (windowSeconds) => {
      if (!windowSeconds) return '';
      if (windowSeconds <= 6 * 3600) return '5 ч';
      if (windowSeconds <= 8 * 86400) return 'Неделя';
      return `${Math.round(windowSeconds / 3600)} ч`;
    };

    const rowStyle = {
      display: 'flex', alignItems: 'center', gap: 6, width: '100%',
      fontSize: 11, lineHeight: 1.2, boxSizing: 'border-box',
    };

    function LimitRow({ title, limit }) {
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
          title: `Осталось ${remaining}% (израсходовано ${used}%)`,
          style: { minWidth: 28, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: barColor },
        }, `${remaining}%`),
        h('span', {
          title: reset ? `Сброс: ${reset}` : 'Время сброса неизвестно',
          'aria-label': reset ? `Сброс: ${reset}` : 'Время сброса неизвестно',
          style: { cursor: 'help', opacity: 0.65, fontSize: 12 },
        }, 'ⓘ'));
    }

    function Panel(props) {
      const wide = props && props.wide;
      const [view, setView] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [folderDraft, setFolderDraft] = React.useState('');
      const [picking, setPicking] = React.useState(false);
      const [folderError, setFolderError] = React.useState('');
      // Custom folder dropdown state. The menu is drawn inside the panel (never
      // appended to document.body, per the UI plugin rules); folderMenuUp flips
      // it above the trigger when the footer leaves no room below.
      const [folderMenuOpen, setFolderMenuOpen] = React.useState(false);
      const [folderMenuUp, setFolderMenuUp] = React.useState(false);
      const folderTriggerRef = React.useRef(null);
      const poll = React.useRef(null);
      const sawPending = React.useRef(false);
      const wasLoggedIn = React.useRef(false);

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

      const logout = async () => {
        try { await fetch('/ai-studio/logout', { method: 'POST' }); } catch {}
        await load();
      };

      const saveFolder = async () => {
        const folder = folderDraft.trim();
        if (!folder) return;
        if (!/^[\w-]{5,64}$/.test(folder)) {
          setFolderError('Неверный identifier папки');
          return;
        }
        try {
          const response = await fetch('/ai-studio/folder', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ folderId: folder }),
          });
          if (!response.ok) {
            setFolderError('Не удалось сохранить папку');
            return;
          }
          setFolderError('');
          setFolderDraft('');
          await load();
          setPicking(false);
        } catch {
          setFolderError('Ошибка сети');
        }
      };

      const pickFolder = async (id) => {
        if (!id) return;
        try {
          const response = await fetch('/ai-studio/folder', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ folderId: id }),
          });
          if (!response.ok) {
            setFolderError('Не удалось сохранить папку');
            await load();
            return;
          }
          setFolderError('');
          setFolderDraft('');
          await load();
          setPicking(false);
        } catch {
          setFolderError('Ошибка сети');
          await load();
        }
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
        // system browser (in a new foreground window). We only trigger it and
        // poll for the result.
        startPolling();
        fetch('/ai-studio/login', { method: 'POST' }).catch(() => {});
      };

      if (!wide) {
        return h('button', {
          type: 'button',
          style: { ...buttonStyle, width: 32, height: 30, padding: 0 },
          title: 'AI Studio', onClick: openLogin, 'aria-label': 'AI Studio',
        }, h('span', { style: { fontSize: 14, lineHeight: 1 } }, '◎'));
      }

      const shell = (children) => h('div', {
        style: { width: '100%', boxSizing: 'border-box', padding: '4px 8px 8px', display: 'flex', flexDirection: 'column', gap: 6 },
      }, children);

      if (!view || !view.loggedIn) {
        const control = h('button', {
          type: 'button', style: buttonStyle, onClick: openLogin,
        }, busy ? 'Ожидание входа…' : 'Войти');
        return shell([
          control,
          view && view.error ? h('div', { style: { fontSize: 10, color: '#d9534f', wordBreak: 'break-word' } }, view.error) : null,
        ]);
      }

      const name = (view.account && (view.account.name || view.account.login || view.account.email)) || 'Яндекс';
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

      // Folder dropdown open/close. Placement is decided from the trigger's live
      // rect: open upward when the footer leaves less room below than above.
      const toggleFolderMenu = () => {
        if (folderMenuOpen) { setFolderMenuOpen(false); return; }
        const el = folderTriggerRef.current;
        if (el) {
          const r = el.getBoundingClientRect();
          const below = window.innerHeight - r.bottom;
          setFolderMenuUp(below < 220 && r.top > below);
        }
        setFolderMenuOpen(true);
      };
      const chooseFolder = (id) => { setFolderMenuOpen(false); pickFolder(id); };

      // Folder picker: a dropdown of folder names plus a manual id field, so the
      // list never blocks typing an id by hand. Choosing from the dropdown applies
      // right away; the ✓ button applies a typed id; ✕ cancels and keeps the
      // current folder (shown only when a folder is already set).
      const folderPicker = h('div', { style: columnStyle },
        folders.length >= 1
          ? h('div', { style: { position: 'relative', width: '100%' } },
              h('button', {
                ref: folderTriggerRef,
                type: 'button',
                onClick: toggleFolderMenu,
                'aria-haspopup': 'listbox',
                'aria-expanded': folderMenuOpen,
                style: {
                  display: 'flex', alignItems: 'center', gap: 6, width: '100%', height: 24,
                  padding: '0 6px', boxSizing: 'border-box', textAlign: 'left',
                  border: '1px solid color-mix(in srgb, currentColor 22%, transparent)', borderRadius: 6,
                  background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 11, cursor: 'pointer',
                },
              },
                h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                  currentFolderName || 'Выберите папку…'),
                h('svg', {
                  width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
                  strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
                  style: { flex: '0 0 auto', opacity: 0.6, transform: folderMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s ease' },
                }, h('polyline', { points: '6 9 12 15 18 9' }))),
              folderMenuOpen
                ? h(React.Fragment, null,
                    h('div', { onClick: () => setFolderMenuOpen(false), style: { position: 'fixed', inset: 0, zIndex: 1000 } }),
                    h('div', {
                      role: 'listbox',
                      style: {
                        position: 'absolute', left: 0, right: 0, zIndex: 1001,
                        ...(folderMenuUp ? { bottom: '100%', marginBottom: 4 } : { top: '100%', marginTop: 4 }),
                        boxSizing: 'border-box', padding: 4, maxHeight: 220, overflowY: 'auto',
                        borderRadius: 8, border: '1px solid var(--dsw-alias-border-l1)',
                        background: 'var(--dsw-alias-bg-layer-2)',
                      },
                    },
                      ...folders.map((f) => {
                        const selected = f.id === view.folderId;
                        return h('div', {
                          key: f.id, role: 'option', 'aria-selected': selected,
                          onClick: () => chooseFolder(f.id),
                          onMouseEnter: (e) => { e.currentTarget.style.background = 'color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent)'; },
                          onMouseLeave: (e) => { e.currentTarget.style.background = 'transparent'; },
                          style: {
                            display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px',
                            borderRadius: 6, cursor: 'pointer', fontSize: 12,
                            color: 'var(--dsw-alias-label-primary)',
                          },
                        },
                          h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, f.name || f.id),
                          selected
                            ? h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flex: '0 0 auto' } },
                                h('polyline', { points: '20 6 9 17 4 12' }))
                            : null);
                      })))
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
          iconButton(saveFolder, 'Применить', h('polyline', { points: '20 6 9 17 4 12' })),
          view.folderId
            ? iconButton(() => { setPicking(false); setFolderDraft(''); setFolderError(''); }, 'Отмена',
                h('line', { x1: 18, y1: 6, x2: 6, y2: 18 }),
                h('line', { x1: 6, y1: 6, x2: 18, y2: 18 }))
            : null),
        folderError
          ? h('div', { style: { fontSize: 10, color: '#d9534f', wordBreak: 'break-word' } }, folderError)
          : null);

      // Current-folder row; the pencil opens (or closes) the picker.
      const folderRow = h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, width: '100%', fontSize: 11 } },
        h('span', {
          title: view.folderId,
          style: {
            flex: 1, minWidth: 0, opacity: 0.75, overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          },
        }, `Папка: ${currentFolderName}`),
        iconButton(() => { setFolderError(''); setPicking((p) => !p); }, 'Изменить папку',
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
          h('div', { style: { fontSize: 10, color: '#d29922', wordBreak: 'break-word' } },
            'Срок действия входа истёк. Нажмите «Обновить», чтобы войти заново.'),
          h('button', { type: 'button', style: buttonStyle, onClick: openLogin },
            busy ? 'Ожидание входа…' : 'Обновить'),
          view.error ? h('div', { style: { fontSize: 10, color: '#d9534f', wordBreak: 'break-word' } }, view.error) : null,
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
            type: 'button', onClick: logout, title: 'Выйти', 'aria-label': 'Выйти',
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
        limits && limits.primary ? h(LimitRow, { title: windowLabel(limits.primary.windowSeconds), limit: limits.primary }) : null,
        limits && limits.secondary ? h(LimitRow, { title: windowLabel(limits.secondary.windowSeconds), limit: limits.secondary }) : null,
        !limits ? h('div', { style: { fontSize: 10, opacity: 0.6 } }, 'Загрузка лимитов…') : null,
        view.error ? h('div', { style: { fontSize: 10, color: '#d9534f', wordBreak: 'break-word' } }, view.error) : null,
      ]);
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: 'yandex-ai-studio', order: -10, label: 'AI Studio',
        }, Panel));
      },
    };
  },
});
