import { useCallback, useEffect, useState } from 'react';
import type {
  BusinessSettings,
  CustomerWithBalance,
  DashboardSummary,
  LanguageCode,
  Product,
  Transaction,
  TransactionType,
} from '@shared/types';
import { api } from './lib/api';
import { Layout, type NavTab } from './components/Layout';
import { OnboardingView } from './components/OnboardingView';
import { TransactionModal } from './components/TransactionModal';
import { DashboardPage } from './pages/DashboardPage';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { CustomersPage } from './pages/CustomersPage';
import { InventoryPage } from './pages/InventoryPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [customers, setCustomers] = useState<CustomerWithBalance[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [booting, setBooting] = useState(true);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Transaction Modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<TransactionType>('cash_sale');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [defaultCustomerId, setDefaultCustomerId] = useState<number | null>(null);

  const loadCoreData = useCallback(async () => {
    setDashLoading(true);
    setDashError(null);
    try {
      const [settingsRes, dashRes, custRes, prodRes] = await Promise.all([
        api.getSettings(),
        api.getDashboard(),
        api.getCustomers(),
        api.getProducts(),
      ]);
      setSettings(settingsRes.settings);
      setDashboard(dashRes);
      setCustomers(custRes.customers);
      setProducts(prodRes.products);
    } catch (err) {
      setDashError(
        err instanceof Error ? err.message : 'Unable to connect to VyapaarVoice server'
      );
    } finally {
      setBooting(false);
      setDashLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCoreData();
  }, [loadCoreData]);

  const handleDataChanged = useCallback(() => {
    setRefreshTrigger((n) => n + 1);
    void loadCoreData();
  }, [loadCoreData]);

  async function handleCompleteOnboarding(options: {
    mode: 'demo' | 'empty';
    merchantName: string;
    language: LanguageCode;
  }) {
    await api.resetDemo({
      mode: options.mode,
      merchantName: options.merchantName,
      language: options.language,
    });
    const updated = await api.updateSettings({
      merchantName: options.merchantName,
      language: options.language,
      onboardingCompleted: true,
    });
    setSettings(updated.settings);
    localStorage.setItem(
      'vyapaarvoice_prefs',
      JSON.stringify({
        merchantName: options.merchantName,
        language: options.language,
      })
    );
    await loadCoreData();
  }

  function openAddModal(
    type: TransactionType = 'cash_sale',
    customerId: number | null = null
  ) {
    setEditingTx(null);
    setTxModalType(type);
    setDefaultCustomerId(customerId);
    setTxModalOpen(true);
  }

  function openEditModal(tx: Transaction) {
    setEditingTx(tx);
    setTxModalType(tx.type);
    setDefaultCustomerId(tx.customerId);
    setTxModalOpen(true);
  }

  async function handleToggleVoice(enabled: boolean) {
    try {
      const res = await api.updateSettings({ voiceEnabled: enabled });
      setSettings(res.settings);
    } catch {
      // ignore
    }
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F7F9F6] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="mx-auto h-10 w-10 rounded-xl bg-[#047857] animate-pulse" />
          <p className="text-sm font-semibold text-[#064E3B]">
            Starting VyapaarVoice...
          </p>
        </div>
      </div>
    );
  }

  if (settings && !settings.onboardingCompleted) {
    return (
      <OnboardingView
        initialMerchantName={settings.merchantName}
        initialLanguage={settings.language}
        onComplete={handleCompleteOnboarding}
      />
    );
  }

  const language: LanguageCode = settings?.language ?? 'en';
  const merchantName = settings?.merchantName ?? 'Sri Lakshmi General Store';

  return (
    <Layout
      activeTab={activeTab}
      onNavigate={setActiveTab}
      merchantName={merchantName}
      language={language}
    >
      {activeTab === 'dashboard' && (
        <DashboardPage
          data={dashboard}
          loading={dashLoading}
          error={dashError}
          language={language}
          onNavigate={setActiveTab}
          onQuickAdd={(type) => openAddModal(type)}
          onRefresh={() => void loadCoreData()}
        />
      )}

      {activeTab === 'voice' && (
        <VoiceAssistantPage
          language={language}
          voiceEnabled={settings?.voiceEnabled ?? true}
          onToggleVoice={(enabled) => void handleToggleVoice(enabled)}
          onTransactionSaved={handleDataChanged}
        />
      )}

      {activeTab === 'transactions' && (
        <TransactionsPage
          refreshTrigger={refreshTrigger}
          onAddTransaction={() => openAddModal('cash_sale')}
          onEditTransaction={openEditModal}
          onChanged={handleDataChanged}
        />
      )}

      {activeTab === 'customers' && (
        <CustomersPage
          merchantName={merchantName}
          refreshTrigger={refreshTrigger}
          onRecordRepayment={(customerId) => openAddModal('repayment', customerId)}
          onChanged={handleDataChanged}
        />
      )}

      {activeTab === 'inventory' && (
        <InventoryPage
          refreshTrigger={refreshTrigger}
          onRecordPurchase={() => openAddModal('inventory_purchase')}
          onChanged={handleDataChanged}
        />
      )}

      {activeTab === 'reports' && <ReportsPage refreshTrigger={refreshTrigger} />}

      {activeTab === 'settings' && settings && (
        <SettingsPage
          settings={settings}
          onSettingsUpdated={(s) => {
            setSettings(s);
            handleDataChanged();
          }}
          onDataReset={handleDataChanged}
        />
      )}

      <TransactionModal
        open={txModalOpen}
        initialType={txModalType}
        editingTransaction={editingTx}
        defaultCustomerId={defaultCustomerId}
        customers={customers}
        products={products}
        onClose={() => setTxModalOpen(false)}
        onSaved={handleDataChanged}
      />
    </Layout>
  );
}

export default App;
