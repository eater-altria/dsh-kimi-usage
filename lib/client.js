/**
 * dsh-kimi-usage — browser half (plain JavaScript, ModuleLoader bundle).
 *
 * Registers a gauge icon in the sidebar footer (sidebar.footer.action, beside
 * Settings). Clicking it fetches GET /api/kimi-usage/usages from the host half
 * and opens a shell.overlay dialog with meter bars for the 5-hour window and
 * the weekly quota (blue < 60%, orange 60-85%, red >= 85%), a refresh button,
 * membership / parallel-limit facts and the credential source label.
 */

(function () {
  'use strict';

  window.__ModuleLoader__.load({
    id: 'dsh-kimi-usage',
    factory: function (require) {
      var module = { exports: {} };
      var exports = module.exports;
      Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

      var React = require('react');
      var h = React.createElement;

      var API_URL = '/api/kimi-usage/usages';
      var CSS_ID = 'kimi-usage-styles';

      var CSS_TEXT = [
        '.kimi-usage-trigger { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: none; border-radius: 8px; background: transparent; color: var(--dsh-color-text-secondary, #6b7280); cursor: pointer; }',
        '.kimi-usage-trigger:hover { background: var(--dsh-color-fill-secondary, rgba(0,0,0,.06)); color: var(--dsh-color-text, #111827); }',
        '.kimi-usage-backdrop { pointer-events: auto; position: fixed; inset: 0; z-index: 1000; background: rgba(15,23,42,.35); display: flex; align-items: center; justify-content: center; }',
        '.kimi-usage-dialog { width: 380px; max-width: calc(100vw - 48px); border-radius: 14px; background: var(--dsh-color-bg-container, #fff); color: var(--dsh-color-text, #111827); box-shadow: 0 18px 50px rgba(15,23,42,.25); padding: 20px 20px 16px; }',
        '.kimi-usage-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }',
        '.kimi-usage-title { font-size: 15px; font-weight: 600; }',
        '.kimi-usage-close { border: none; background: transparent; font-size: 16px; line-height: 1; cursor: pointer; color: var(--dsh-color-text-secondary, #6b7280); padding: 4px 6px; border-radius: 6px; }',
        '.kimi-usage-close:hover { background: var(--dsh-color-fill-secondary, rgba(0,0,0,.06)); }',
        '.kimi-usage-meta { font-size: 12px; color: var(--dsh-color-text-secondary, #6b7280); margin-bottom: 14px; min-height: 15px; }',
        '.kimi-usage-meter { margin-bottom: 14px; }',
        '.kimi-usage-meter-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; }',
        '.kimi-usage-meter-label { font-size: 13px; font-weight: 500; }',
        '.kimi-usage-meter-nums { font-size: 12px; color: var(--dsh-color-text-secondary, #6b7280); }',
        '.kimi-usage-bar { height: 10px; border-radius: 999px; background: var(--dsh-color-fill-secondary, rgba(0,0,0,.08)); overflow: hidden; }',
        '.kimi-usage-bar-fill { height: 100%; border-radius: 999px; transition: width .4s ease; }',
        '.kimi-usage-bar-fill.ok { background: #3b82f6; }',
        '.kimi-usage-bar-fill.warn { background: #f59e0b; }',
        '.kimi-usage-bar-fill.danger { background: #ef4444; }',
        '.kimi-usage-meter-sub { margin-top: 5px; font-size: 12px; color: var(--dsh-color-text-secondary, #6b7280); display: flex; justify-content: space-between; }',
        '.kimi-usage-foot { display: flex; align-items: center; justify-content: space-between; border-top: 1px solid var(--dsh-color-border, rgba(0,0,0,.08)); padding-top: 10px; margin-top: 4px; font-size: 12px; color: var(--dsh-color-text-secondary, #6b7280); }',
        '.kimi-usage-refresh { border: 1px solid var(--dsh-color-border, rgba(0,0,0,.12)); background: transparent; color: var(--dsh-color-text, #111827); font-size: 12px; padding: 4px 10px; border-radius: 7px; cursor: pointer; }',
        '.kimi-usage-refresh:hover { background: var(--dsh-color-fill-secondary, rgba(0,0,0,.06)); }',
        '.kimi-usage-refresh:disabled { opacity: .5; cursor: default; }',
        '.kimi-usage-error { font-size: 13px; color: #ef4444; padding: 18px 4px; text-align: center; word-break: break-all; }',
        '.kimi-usage-loading { font-size: 13px; color: var(--dsh-color-text-secondary, #6b7280); padding: 18px 4px; text-align: center; }',
      ].join('\n');

      function injectStyles() {
        if (document.querySelector('style[data-plugin-css="' + CSS_ID + '"]')) return;
        var el = document.createElement('style');
        el.setAttribute('data-plugin-css', CSS_ID);
        el.textContent = CSS_TEXT;
        document.head.appendChild(el);
      }

      // ---- tiny shared store (trigger and overlay live in different slots) ----
      var store = {
        state: { open: false, loading: false, error: null, data: null },
        listeners: [],
        set: function (patch) {
          this.state = Object.assign({}, this.state, patch);
          for (var i = 0; i < this.listeners.length; i++) this.listeners[i]();
        },
        subscribe: function (l) {
          var self = this;
          self.listeners.push(l);
          return function () {
            self.listeners = self.listeners.filter(function (x) { return x !== l; });
          };
        },
      };

      function useStore() {
        var pair = React.useState(store.state);
        React.useEffect(function () {
          return store.subscribe(function () { pair[1](store.state); });
        }, []);
        return pair[0];
      }

      function refresh() {
        store.set({ loading: true, error: null });
        fetch(API_URL, { headers: { accept: 'application/json' } })
          .then(function (res) { return res.json(); })
          .then(function (result) {
            if (result && result.ok) {
              store.set({ loading: false, data: result });
            } else {
              store.set({ loading: false, error: (result && result.error) || '未知错误' });
            }
          })
          .catch(function (e) {
            store.set({ loading: false, error: String((e && e.message) || e) });
          });
      }

      function GaugeIcon() {
        return h('svg', {
          width: 18, height: 18, viewBox: '0 0 24 24',
          fill: 'none', stroke: 'currentColor', strokeWidth: 2,
          strokeLinecap: 'round', strokeLinejoin: 'round',
        },
          h('path', { d: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' }),
          h('path', { d: 'M12 9V7' }),
          h('path', { d: 'M4.2 19.2a10 10 0 1 1 15.6 0' }));
      }

      function formatReset(iso) {
        if (!iso) return '—';
        try {
          var d = new Date(iso);
          if (isNaN(d.getTime())) return iso;
          return d.toLocaleString();
        } catch (e) {
          return iso;
        }
      }

      function Meter(props) {
        var detail = props.detail;
        var limit = Number(detail.limit);
        var used = Number(detail.used);
        var remaining = detail.remaining !== '' ? Number(detail.remaining) : limit - used;
        var pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
        var level = pct >= 85 ? 'danger' : pct >= 60 ? 'warn' : 'ok';
        return h('div', { className: 'kimi-usage-meter' },
          h('div', { className: 'kimi-usage-meter-head' },
            h('span', { className: 'kimi-usage-meter-label' }, props.label),
            h('span', { className: 'kimi-usage-meter-nums' },
              String(used) + ' / ' + String(limit) + '（' + pct + '%）')),
          h('div', { className: 'kimi-usage-bar' },
            h('div', { className: 'kimi-usage-bar-fill ' + level, style: { width: pct + '%' } })),
          h('div', { className: 'kimi-usage-meter-sub' },
            h('span', null, '剩余 ' + String(remaining)),
            h('span', null, '重置: ' + formatReset(detail.resetTime))));
      }

      function dialogBody(state) {
        if (state.loading && !state.data) {
          return h('div', { className: 'kimi-usage-loading' }, '正在获取用量…');
        }
        if (state.error) {
          return h('div', { className: 'kimi-usage-error' }, state.error);
        }
        var data = state.data;
        if (!data) {
          return h('div', { className: 'kimi-usage-loading' }, '暂无数据');
        }
        var children = [];
        if (data.fiveHour) children.push(h(Meter, { key: '5h', label: '5 小时限额', detail: data.fiveHour }));
        if (data.weekly) children.push(h(Meter, { key: 'week', label: '周限额', detail: data.weekly }));
        if (children.length === 0) {
          children.push(h('div', { key: 'empty', className: 'kimi-usage-loading' }, '接口未返回限额数据'));
        }
        return h(React.Fragment, null, children);
      }

      function Overlay() {
        var state = useStore();
        if (!state.open) return null;
        var data = state.data;
        var meta = data
          ? '会员: ' + (data.membership || '—')
            + (data.parallel ? ' · 并发上限 ' + data.parallel : '')
            + ' · 更新于 ' + formatReset(data.fetchedAt)
          : '';
        return h('div', {
          className: 'kimi-usage-backdrop',
          onClick: function () { store.set({ open: false }); },
        },
          h('div', {
            className: 'kimi-usage-dialog',
            onClick: function (e) { e.stopPropagation(); },
          },
            h('div', { className: 'kimi-usage-head' },
              h('span', { className: 'kimi-usage-title' }, 'Kimi Coding 用量'),
              h('button', {
                className: 'kimi-usage-close',
                title: '关闭',
                onClick: function () { store.set({ open: false }); },
              }, '✕')),
            h('div', { className: 'kimi-usage-meta' }, meta || ' '),
            dialogBody(state),
            h('div', { className: 'kimi-usage-foot' },
              h('span', null, data && data.keyEnv
                ? '凭证: ' + data.keyEnv + (data.keySource ? '（' + data.keySource + '）' : '')
                : ''),
              h('button', {
                className: 'kimi-usage-refresh',
                disabled: state.loading,
                onClick: refresh,
              }, state.loading ? '刷新中…' : '刷新'))));
      }

      function Trigger() {
        return h('button', {
          className: 'kimi-usage-trigger',
          title: 'Kimi Coding 用量',
          onClick: function () {
            store.set({ open: true });
            refresh();
          },
        }, h(GaugeIcon));
      }

      function apply(ctx) {
        injectStyles();
        if (ctx && ctx.effect) {
          ctx.effect(function () {
            return function () {
              var tag = document.querySelector('style[data-plugin-css="' + CSS_ID + '"]');
              if (tag) tag.remove();
            };
          }, 'kimi-usage: styles');
        }
        if (ctx && ctx.slots) {
          ctx.slots.inject('sidebar.footer.action', function () {
            return ctx.slots.register({
              name: 'sidebar.footer.action', id: 'kimi-usage', order: 30, label: 'Kimi 用量',
            }, Trigger);
          });
          ctx.slots.inject('shell.overlay', function () {
            return ctx.slots.register({
              name: 'shell.overlay', id: 'kimi-usage-modal', order: 30,
            }, Overlay);
          });
        }
      }

      exports.apply = apply;
      exports.inject = ['slots'];
      exports.default = { apply: apply, inject: ['slots'] };

      return module.exports;
    },
  });
})();
