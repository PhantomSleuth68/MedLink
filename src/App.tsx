import React, { useEffect, useMemo, useState } from 'react';
import { AppPage, ConsentPermissions, DemoUser, HandoffRecord } from './types';
import { DEMO_USERS } from './data/seedData';
import {
  loadActiveUserId,
  loadHandoffs,
  resetDemoData,
  saveActiveUserId,
  saveHandoffs,
} from './services/storage';
import { projectHandoffForViewer } from './services/consent';
import { getUnverifiedDiscrepancyCount } from './services/workflow';
import { generateId } from './utils/format';
import { AppShell } from './components/AppShell';
import { ToastContainer, ToastMessage } from './components/Feedback';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CreateHandoffPage } from './pages/CreateHandoffPage';
import { HandoffDetailPage } from './pages/HandoffDetailPage';
import { TasksPage } from './pages/TasksPage';
import { PatientViewPage } from './pages/PatientViewPage';

export const App: React.FC = () => {
  const [handoffs, setHandoffs] = useState<HandoffRecord[]>(() => loadHandoffs());
  const [currentUser, setCurrentUser] = useState<DemoUser | null>(() => {
    const savedId = loadActiveUserId();
    return DEMO_USERS.find((u) => u.id === savedId) ?? null;
  });
  const [currentPage, setCurrentPage] = useState<AppPage>(() => {
    const savedId = loadActiveUserId();
    const user = DEMO_USERS.find((u) => u.id === savedId);
    if (!user) return 'login';
    return user.role === 'patient' ? 'patient' : 'dashboard';
  });
  const [selectedHandoffId, setSelectedHandoffId] = useState<string>('HO-1042');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    saveHandoffs(handoffs);
  }, [handoffs]);

  const addToast = (message: string, type: ToastMessage['type'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleSelectUser = (user: DemoUser) => {
    setCurrentUser(user);
    saveActiveUserId(user.id);
    if (user.role === 'patient') {
      const patientHandoff = handoffs.find((h) => h.patient.id === user.patientId);
      if (patientHandoff) setSelectedHandoffId(patientHandoff.id);
      setCurrentPage('patient');
      addToast(`Signed in as ${user.name} (Patient View).`, 'info');
    } else {
      if (currentPage === 'patient') {
        setCurrentPage('dashboard');
      } else if (!currentUser) {
        setCurrentPage('dashboard');
      }
      addToast(`Signed in as ${user.name}.`, 'info');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    saveActiveUserId(null);
    setCurrentPage('login');
  };

  const handleResetDemo = () => {
    const seeded = resetDemoData();
    setHandoffs(seeded);
    setSelectedHandoffId('HO-1042');
    addToast('Demo data reset to the original fictional seed scenario (Maya Rao & team).', 'info');
  };

  const handleOpenHandoff = (handoffId: string) => {
    setSelectedHandoffId(handoffId);
    setCurrentPage('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveNewHandoff = (record: HandoffRecord) => {
    setHandoffs((prev) => [record, ...prev]);
    setSelectedHandoffId(record.id);
    setCurrentPage('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    addToast(
      record.status === 'Sent'
        ? `Handoff ${record.id} approved, analysed, and sent to ${record.receivingOrgName}.`
        : `Draft handoff ${record.id} saved and analysed.`,
      'success'
    );
  };

  const handleMutateHandoff = (
    handoffId: string,
    updater: (prev: HandoffRecord) => HandoffRecord,
    toastMessage?: string,
    toastType: ToastMessage['type'] = 'success'
  ) => {
    setHandoffs((prev) =>
      prev.map((h) => (h.id === handoffId ? updater(h) : h))
    );
    if (toastMessage) addToast(toastMessage, toastType);
  };

  const handleUpdateConsent = (handoffId: string, updatedConsent: ConsentPermissions) => {
    setHandoffs((prev) =>
      prev.map((h) => {
        if (h.id !== handoffId) return h;
        return {
          ...h,
          consent: updatedConsent,
          updatedAt: new Date().toISOString(),
          activityLog: [
            ...h.activityLog,
            {
              id: generateId('act'),
              handoffId: h.id,
              timestamp: new Date().toISOString(),
              actorName: currentUser?.name || h.patient.fullName,
              actorOrg: 'Patient Portal',
              action: 'Sharing permissions updated',
              detail: 'Consent preferences recorded in demo environment.',
              kind: 'consent',
              patientVisible: true,
            },
          ],
        };
      })
    );
    addToast('Sharing consent preferences updated (demo state).', 'info');
  };

  const rawSelectedHandoff = useMemo(
    () => handoffs.find((h) => h.id === selectedHandoffId) ?? handoffs[0],
    [handoffs, selectedHandoffId]
  );

  const projectedSelected = useMemo(() => {
    if (!currentUser || !rawSelectedHandoff) return null;
    return projectHandoffForViewer(rawSelectedHandoff, currentUser);
  }, [rawSelectedHandoff, currentUser]);

  const projectedHandoffs = useMemo(() => {
    if (!currentUser) return handoffs;
    return handoffs.map((h) => projectHandoffForViewer(h, currentUser).handoff);
  }, [handoffs, currentUser]);

  const patientScopedHandoff = useMemo(() => {
    if (currentUser?.role === 'patient') {
      return (
        handoffs.find((h) => h.patient.id === currentUser.patientId) ??
        handoffs.find((h) => h.id === 'HO-1042') ??
        handoffs[0]
      );
    }
    return rawSelectedHandoff;
  }, [currentUser, handoffs, rawSelectedHandoff]);

  const openTaskCount = useMemo(
    () =>
      projectedHandoffs.reduce(
        (sum, h) => sum + h.tasks.filter((t) => t.status !== 'Completed').length,
        0
      ),
    [projectedHandoffs]
  );

  const awaitingInfoCount = useMemo(
    () => projectedHandoffs.filter((h) => h.status === 'Awaiting information').length,
    [projectedHandoffs]
  );

  if (!currentUser || currentPage === 'login') {
    return (
      <>
        <LoginPage onSelectUser={handleSelectUser} />
        <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />
      </>
    );
  }

  return (
    <>
      <AppShell
        currentUser={currentUser}
        currentPage={currentPage}
        openTaskCount={openTaskCount}
        awaitingInfoCount={awaitingInfoCount}
        onNavigate={(page) => {
          setCurrentPage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSwitchUser={handleSelectUser}
        onLogout={handleLogout}
        onResetDemo={handleResetDemo}
      >
        {currentPage === 'dashboard' && (
          <DashboardPage
            currentUser={currentUser}
            handoffs={projectedHandoffs}
            onOpenHandoff={handleOpenHandoff}
            onCreateNew={() => {
              setCurrentPage('create');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenTasks={() => {
              setCurrentPage('tasks');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {currentPage === 'create' && (
          <CreateHandoffPage
            currentUser={currentUser}
            existingIds={handoffs.map((h) => h.id)}
            onCancel={() => setCurrentPage('dashboard')}
            onSaveHandoff={handleSaveNewHandoff}
          />
        )}

        {currentPage === 'detail' && projectedSelected && rawSelectedHandoff && (
          <HandoffDetailPage
            currentUser={currentUser}
            handoff={projectedSelected.handoff}
            restrictions={projectedSelected.restrictions}
            underlyingUnverifiedCount={getUnverifiedDiscrepancyCount(rawSelectedHandoff)}
            onBack={() => setCurrentPage('dashboard')}
            onMutateHandoff={handleMutateHandoff}
            onNotify={addToast}
            onOpenPatientPreview={() => setCurrentPage('patient')}
          />
        )}

        {currentPage === 'tasks' && (
          <TasksPage
            currentUser={currentUser}
            handoffs={projectedHandoffs}
            onOpenHandoff={handleOpenHandoff}
            onMutateHandoff={handleMutateHandoff}
          />
        )}

        {currentPage === 'patient' && patientScopedHandoff && (
          <PatientViewPage
            handoff={patientScopedHandoff}
            isPreviewMode={currentUser.role !== 'patient'}
            onUpdateConsent={handleUpdateConsent}
            onBackToDashboard={
              currentUser.role !== 'patient'
                ? () => setCurrentPage('detail')
                : undefined
            }
          />
        )}
      </AppShell>
      <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />
    </>
  );
};

export default App;
