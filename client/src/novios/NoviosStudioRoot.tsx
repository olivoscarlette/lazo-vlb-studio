import React, { useEffect, useState } from 'react';
import { WeddingProvider, useWedding } from './context/WeddingContext';
import { useAuth } from '../context/AuthContext';
import { AppShell } from './components/AppShell';
import { WelcomeScreen } from './components/WelcomeScreen';
import { HomeView } from './views/HomeView';
import { BudgetView } from './views/BudgetView';
import { GuestsView } from './views/GuestsView';
import { ChecklistView } from './views/ChecklistView';
import { MyDayView } from './views/MyDayView';
import { NoviosReunionesView } from './views/NoviosReunionesView';
import { LazoTab } from './types/lazo';

interface NoviosStudioRootProps {
  embedded?: boolean;
  forcedTab?: LazoTab;
  initialGuestsSubTab?: 'lista' | 'mesas';
  weddingDayMode?: boolean;
  previewAsNovios?: boolean;
  onTabChange?: (tab: LazoTab) => void;
}

const EMBEDDED_TABS: Array<{ id: LazoTab; label: string }> = [
  { id: 'inicio', label: 'Mi Boda' },
  { id: 'presupuesto', label: 'Presupuesto' },
  { id: 'invitados', label: 'Invitados & Mesas' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'midia', label: 'El Gran Día' }
];

const NoviosStudioInner: React.FC<NoviosStudioRootProps> = ({
  embedded = false,
  forcedTab,
  initialGuestsSubTab,
  weddingDayMode = false,
  onTabChange
}) => {
  const { wedding, flags, loading, saving, updateWedding } = useWedding();
  const { user, currentWedding, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<LazoTab>(forcedTab || 'inicio');
  const [dismissedWelcomeIds, setDismissedWelcomeIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (forcedTab) {
      setActiveTab(forcedTab);
    }
  }, [forcedTab]);

  const handleSelectTab = (tab: LazoTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] bg-[#FAF7F6] flex flex-col items-center justify-center text-[#4E3841]">
        <div className="w-10 h-10 rounded-full border-2 border-[#ECE2E4] border-t-[#C48B81] animate-spin mb-4" />
        <img
          src="/lazo-logo.png"
          alt="Lazo"
          className="h-9 w-auto object-contain mb-1"
        />
        <span className="text-[11px] text-[#8C767E] uppercase tracking-[0.22em] mt-1">
          Cargando información de la boda...
        </span>
      </div>
    );
  }

  if (!wedding) {
    return (
      <div className="min-h-[60vh] bg-[#FAF7F6] flex flex-col items-center justify-center text-center px-6 text-[#4E3841] space-y-4">
        <img src="/lazo-logo.png" alt="Lazo" className="h-10 w-auto object-contain" />
        <p className="text-sm text-[#6E605C] max-w-sm">
          No encontramos un evento activo asignado a esta sesión. Intenta recargar o volver a iniciar sesión.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-full bg-white border border-[#ECE2E4] text-xs font-medium text-[#4E3841] hover:bg-[#FAF7F6] cursor-pointer"
          >
            Recargar
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="px-4 py-2 rounded-full bg-[#8F606A] text-white text-xs font-medium hover:bg-[#7B505A] cursor-pointer"
          >
            Volver al login
          </button>
        </div>
      </div>
    );
  }

  const content = (
    <>
      {activeTab === 'inicio' && <HomeView onNavigate={handleSelectTab} />}
      {activeTab === 'presupuesto' && <BudgetView weddingDayMode={weddingDayMode} />}
      {activeTab === 'invitados' && (
        <GuestsView
          initialSubTab={initialGuestsSubTab}
          mesasOnly={embedded && initialGuestsSubTab === 'mesas'}
          weddingDayMode={weddingDayMode}
        />
      )}
      {activeTab === 'checklist' && <ChecklistView />}
      {activeTab === 'midia' && <MyDayView weddingDayMode={weddingDayMode} />}
      {activeTab === 'reuniones' && <NoviosReunionesView />}
    </>
  );

  if (embedded) {
    return (
      <div className="max-w-[1440px] mx-auto space-y-2 pb-10">
        <div className="flex justify-end">
          <span className="text-[11px] text-[#8C767E] font-light">
            {saving ? 'Guardando cambios...' : '✓ Sincronizado en tiempo real con Novios'}
          </span>
        </div>
        {content}
      </div>
    );
  }

  // First-time exclusive welcome screen for NOVIOS only
  // (Demo/recording mode: always show on load for Andrea's Despedida test event)
  const weddingIdKey = currentWedding?.id || '';
  const isAndreaDespedidaDemo =
    weddingIdKey === 'wed_1795461449591_ik0w' ||
    (wedding.profile.partner1.trim().toLowerCase() === 'andrea' &&
      (wedding.profile.eventType || '').toLowerCase().includes('despedida'));
  const localSeen =
    typeof window !== 'undefined' && weddingIdKey
      ? localStorage.getItem(`lazo_welcome_seen_${weddingIdKey}`) === '1'
      : false;
  const shouldShowWelcome =
    user?.role === 'NOVIOS' &&
    Boolean(weddingIdKey) &&
    !dismissedWelcomeIds[weddingIdKey] &&
    (isAndreaDespedidaDemo || (!wedding.profile.welcomeSeen && !localSeen));

  if (shouldShowWelcome) {
    return (
      <WelcomeScreen
        profile={wedding.profile}
        isVirtualNovios={flags.isVirtualNovios}
        onEnter={() => {
          setDismissedWelcomeIds(prev => ({ ...prev, [weddingIdKey]: true }));
          if (!isAndreaDespedidaDemo) {
            if (typeof window !== 'undefined' && weddingIdKey) {
              localStorage.setItem(`lazo_welcome_seen_${weddingIdKey}`, '1');
            }
            updateWedding(prev => ({
              ...prev,
              profile: { ...prev.profile, welcomeSeen: true }
            }));
          }
        }}
      />
    );
  }

  return (
    <AppShell activeTab={activeTab} onSelectTab={handleSelectTab}>
      {!flags.isAdmin && flags.isLockedForNovios && (
        <div className="mb-4 rounded-2xl border border-[#C48B81]/35 bg-[#FDF8F6] px-4 py-3 flex items-center gap-3 text-[13px] text-[#5C4440]">
          <span className="shrink-0 text-base">🔒</span>
          <span>
            <strong className="font-semibold text-[#4E3841]">Modo Producción Final activo</strong> — tu boda está cerrada para el evento en modo solo lectura. Si necesitas un cambio de último minuto, avísale a tu coordinadora.
          </span>
        </div>
      )}
      {content}
    </AppShell>
  );
};

export const NoviosStudioRoot: React.FC<NoviosStudioRootProps> = props => {
  return (
    <WeddingProvider weddingDayMode={props.weddingDayMode} previewAsNovios={props.previewAsNovios}>
      <NoviosStudioInner {...props} />
    </WeddingProvider>
  );
};
