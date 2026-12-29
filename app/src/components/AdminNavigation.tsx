import { useEffect, useRef, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, X, type LucideIcon } from 'lucide-react';

export interface AdminSection<Id extends string> {
  id: Id;
  label: string;
  icon: LucideIcon;
  count?: number;
}

interface AdminNavigationProps<Id extends string> {
  sections: AdminSection<Id>[];
  active: Id;
  onChange: (id: Id) => void;
}

const preferenceKey = 'docipdf-admin-sidebar-collapsed';
const railColor = 'bg-[#302238] text-[#f7edf8]';
const toggleStyle = 'grid size-10 shrink-0 place-items-center rounded-lg text-[#e7d7e8] hover:bg-[#503854] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#edaee0]';

export function AdminNavigation<Id extends string>({ sections, active, onChange }: AdminNavigationProps<Id>) {
  const drawer = useRef<HTMLDialogElement>(null);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(preferenceKey) === 'true'; }
    catch { return false; }
  });

  useEffect(() => {
    try { localStorage.setItem(preferenceKey, String(collapsed)); }
    catch { /* Navigation works without storage. */ }
  }, [collapsed]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeWhenDesktop = () => { if (desktop.matches) drawer.current?.close(); };
    desktop.addEventListener('change', closeWhenDesktop);
    return () => desktop.removeEventListener('change', closeWhenDesktop);
  }, []);

  const links = (iconsOnly: boolean) => (
    <nav aria-label="Admin sections" className="space-y-0.5">
      {sections.map(({ id, label, icon: Icon, count }) => (
        <button key={id} type="button" aria-current={id === active ? 'page' : undefined}
          title={iconsOnly ? label : undefined} aria-label={iconsOnly ? label : undefined}
          onClick={() => { onChange(id); drawer.current?.close(); }}
          className={`relative flex min-h-11 w-full min-w-0 items-center rounded-lg text-start text-sm font-medium text-[#e7d7e8] hover:bg-[#463149] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#edaee0] aria-[current=page]:bg-[#57365c] aria-[current=page]:text-white ${iconsOnly ? 'justify-center px-2' : 'gap-3 px-3'}`}>
          {id === active && <span className="absolute start-0 h-5 w-0.5 rounded-full bg-[#efa5d5]" aria-hidden="true" />}
          <Icon className="size-[18px] shrink-0" aria-hidden="true" />
          {!iconsOnly && <><span className="min-w-0 grow break-words">{label}</span>
            {count !== undefined && <span className="shrink-0 rounded-md bg-[#49344d] px-1.5 py-0.5 text-xs tabular-nums text-[#f1e4f1]">{count}</span>}
          </>}
        </button>
      ))}
    </nav>
  );

  return (
    <>
      <aside className={`${railColor} sticky top-20 hidden max-h-[calc(100dvh-6rem)] self-start overflow-y-auto overscroll-contain rounded-xl border border-[#4c3650] p-2 lg:block ${collapsed ? 'w-[3.75rem]' : 'w-[14rem]'}`}>
        <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#513954] pb-2">
          {!collapsed && <span className="ps-3 text-xs font-semibold text-[#e7d7e8]">Workspace</span>}
          <button type="button" className={toggleStyle} aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
          </button>
        </div>
        {links(collapsed)}
      </aside>

      <div className={`${railColor} flex min-w-0 items-center gap-2 rounded-xl p-1.5 lg:hidden`}>
        <button type="button" aria-haspopup="dialog" aria-controls="admin-sections-drawer"
          className={`${toggleStyle} size-11`} aria-label="Open sidebar" onClick={() => drawer.current?.showModal()}>
          <PanelLeftOpen size={19} aria-hidden="true" />
        </button>
        <span className="min-w-0 break-words pe-2 text-sm font-semibold">{sections.find(({ id }) => id === active)?.label}</span>
      </div>

      <dialog ref={drawer} id="admin-sections-drawer" aria-labelledby="admin-sections-title"
        onClick={(event) => { if (event.target === event.currentTarget) drawer.current?.close(); }}
        className={`${railColor} fixed inset-y-0 start-0 end-auto m-0 h-dvh max-h-none w-[min(19rem,calc(100vw-2rem))] max-w-none overflow-hidden border-e border-[#4c3650] p-0 backdrop:bg-[#1c1123]/65`}>
        <div className="flex h-full flex-col gap-2 p-3">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#513954] pb-2 ps-3">
            <h2 id="admin-sections-title" className="font-display text-sm font-bold">Workspace</h2>
            <button type="button" className={toggleStyle} aria-label="Close sidebar" onClick={() => drawer.current?.close()}>
              <X size={19} aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-1">{links(false)}</div>
        </div>
      </dialog>
    </>
  );
}
