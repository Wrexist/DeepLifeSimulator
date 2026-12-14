/**
 * HustleApp - root shell for the in-game business platform.
 *
 * Mounts when the player taps the Company tile. Owns the internal nav state
 * machine (no React Navigation nested container) and the modal host. Three
 * routes:
 *   - dashboard (default) - multi-company overview
 *   - detail (companyId)  - single-company deep view
 *   - create              - found a new company
 *
 * Modals route through PulseApp-style state machine in this component:
 * hire, campaign, scandal, IPO, acquisition. Each is a `Sheet`.
 *
 * Founding a company big enough for the purchase moment (S3 §1.3) hands over
 * here with a `FoundingMoment`: the company page mounts at once and the
 * `AcquireSheet` rises over it after `MODAL_HANDOFF_MS` - the new HQ, its
 * windows lit, "Open for business", the real cash counting down.
 */
import React, { useCallback, useState } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import { StyleSheet, View } from 'react-native';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';
import { formatMoney } from '@/utils/moneyFormatting';
import { useTimerManager } from '@/hooks/useTimerManager';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { appStageHue } from '@/lib/config/appIdentity';
import AcquireSheet from '@/components/stage/AcquireSheet';
import { HQ_ART, hqSource, hqStageParts } from './utils/hqStage';
import DashboardScreen from './screens/DashboardScreen';
import CompanyDetailScreen from './screens/CompanyDetailScreen';
import CreateCompanyScreen, { type FoundingMoment } from './screens/CreateCompanyScreen';
import HireEmployeeModal from './modals/HireEmployeeModal';
import LaunchCampaignModal from './modals/LaunchCampaignModal';
import ResolveScandalModal from './modals/ResolveScandalModal';
import IPOModal from './modals/IPOModal';
import AcquireModal from './modals/AcquireModal';
import CompanyExitMoment, { type CompanyExit } from './CompanyExitMoment';

type HustleRoute =
  | { kind: 'dashboard' }
  | { kind: 'detail'; companyId: string }
  | { kind: 'create' };

interface HustleAppProps {
  onBack: () => void;
}

export default function HustleApp({ onBack }: HustleAppProps) {
  const { gameState } = useGame();
  const { theme } = useTheme();
  const [route, setRoute] = useState<HustleRoute>({ kind: 'dashboard' });
  const [modal, setModal] = useState<
    | null
    | { kind: 'hire' | 'campaign' | 'scandal' | 'ipo' | 'acquire'; companyId: string }
  >(null);

  // The app quotes founding costs, salaries and upgrade prices on every
  // screen; the balance they are checked against belongs in the bar.
  const cash = gameState.stats?.money ?? 0;

  const openDetail = useCallback((companyId: string) => setRoute({ kind: 'detail', companyId }), []);
  const openCreate = useCallback(() => setRoute({ kind: 'create' }), []);
  const backToDashboard = useCallback(() => setRoute({ kind: 'dashboard' }), []);
  useAppBack(route.kind !== 'dashboard', backToDashboard);

  const [founded, setFounded] = useState<FoundingMoment | null>(null);
  const [foundedOpen, setFoundedOpen] = useState(false);
  const { setTimeout: scheduleHandoff } = useTimerManager();
  const handleCreated = useCallback((id: string, moment?: FoundingMoment) => {
    setRoute({ kind: 'detail', companyId: id });
    if (moment) {
      setFounded(moment);
      scheduleHandoff(() => setFoundedOpen(true), MODAL_HANDOFF_MS);
    }
  }, [scheduleHandoff]);

  // IM3 "#6": a company changing hands (IPO, acquisition, sale) is a moment.
  // The sheet that started it closes first; the moment opens after
  // MODAL_HANDOFF_MS (two RN Modals swapped in one commit strand the closing
  // layer on iOS). Kept after Continue so the sheet paints it through its exit.
  const [exit, setExit] = useState<CompanyExit | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const openExit = useCallback((moment: CompanyExit) => {
    setModal(null);
    setExit(moment);
    scheduleHandoff(() => setExitOpen(true), MODAL_HANDOFF_MS);
  }, [scheduleHandoff]);
  const handleSold = useCallback((moment: CompanyExit) => {
    setRoute({ kind: 'dashboard' });
    openExit(moment);
  }, [openExit]);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {route.kind === 'dashboard' && (
        <>
          <AppHeader
            title="Hustle"
            onBack={onBack}

            right={<CashChip value={formatMoney(cash)} />}
          />
          <DashboardScreen onOpenCompany={openDetail} onCreateCompany={openCreate} />
        </>
      )}

      {route.kind === 'create' && (
        <CreateCompanyScreen
          onBack={backToDashboard}
          onCreated={handleCreated}
        />
      )}

      {route.kind === 'detail' && (
        <CompanyDetailScreen
          companyId={route.companyId}
          onBack={backToDashboard}
          onOpenHire={() => setModal({ kind: 'hire', companyId: route.companyId })}
          onOpenCampaign={() => setModal({ kind: 'campaign', companyId: route.companyId })}
          onOpenScandal={() => setModal({ kind: 'scandal', companyId: route.companyId })}
          onOpenIPO={() => setModal({ kind: 'ipo', companyId: route.companyId })}
          onOpenAcquisitions={() => setModal({ kind: 'acquire', companyId: route.companyId })}
          onSold={handleSold}
        />
      )}

      {/* Modals */}
      {modal?.kind === 'hire' && (
        <HireEmployeeModal visible companyId={modal.companyId} onDismiss={() => setModal(null)} />
      )}
      {modal?.kind === 'campaign' && (
        <LaunchCampaignModal visible companyId={modal.companyId} onDismiss={() => setModal(null)} />
      )}
      {modal?.kind === 'scandal' && (
        <ResolveScandalModal visible companyId={modal.companyId} onDismiss={() => setModal(null)} />
      )}
      {modal?.kind === 'ipo' && (
        <IPOModal visible companyId={modal.companyId} onDismiss={() => setModal(null)} onListed={openExit} />
      )}
      {modal?.kind === 'acquire' && (
        <AcquireModal visible companyId={modal.companyId} onDismiss={() => setModal(null)} onAcquired={openExit} />
      )}

      {/* Listed, Acquired, Sold: the company's own HQ lights up or goes dark. */}
      <CompanyExitMoment exit={exit} visible={exitOpen} onClose={() => setExitOpen(false)} />

      {/* A big founding: the HQ rises, its windows light, the cash counts down. */}
      {founded ? (
        <AcquireSheet
          visible={foundedOpen}
          onDone={() => setFoundedOpen(false)}
          asset={hqSource(HQ_ART[founded.industry])}
          masks={hqStageParts(HQ_ART[founded.industry], true)}
          assetLabel={`${founded.name} headquarters, lights on`}
          hue={appStageHue('company')}
          kicker="New company"
          title="Open for business"
          accentLine={founded.name}
          cash={{ before: founded.before, after: founded.after }}
          stats={[{ label: 'Founding cost', value: formatMoney(Math.max(0, founded.before - founded.after)) }]}
          testID="company-founded"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
