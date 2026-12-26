import { useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { EmployeeAdvancesPage } from './pages/EmployeeAdvancesPage'
import { CustomerPaymentsPage } from './pages/CustomerPaymentsPage'
import { SupplierPaymentsPage } from './pages/SupplierPaymentsPage'
import { ScheduledReportsPage } from './pages/ScheduledReportsPage'
import { AuthProvider as AdminAuthProvider, useAuth } from './lib/AuthContext'
import { AdminLoginPage, NewPasswordPage } from './pages/AdminLoginPage'
import { PAGE_RIGHTS }         from './lib/rights'
import { AdminDashboard }      from './pages/AdminDashboard'
import { AdminProductFields }  from './pages/AdminProductFields'
import { AdminProductJobs }    from './pages/AdminProductJobs'
import { ProductsPage }        from './pages/ProductsPage'
import { CategoriesPage }      from './pages/CategoriesPage'
import { StorefrontSettingsPage } from './pages/StorefrontSettingsPage'
import { InvoiceDocumentPage } from './pages/InvoiceDocumentPage'
import { OnlineOrderSummaryPage } from './pages/OnlineOrderSummaryPage'
import { BrandsPage }          from './pages/BrandsPage'
import { OrdersPage }          from './pages/OrdersPage'
import { OnlineOrderHandlingPage } from './pages/OnlineOrderHandlingPage'
import { CustomersPage }       from './pages/CustomersPage'
import { SuppliersPage }       from './pages/SuppliersPage'
import { StockPage }           from './pages/StockPage'
import { StockInPage }         from './pages/StockInPage'
import { MaterialsPage }       from './pages/MaterialsPage'
import { WarehousesPage }      from './pages/WarehousesPage'
import { CountriesPage }       from './pages/CountriesPage'
import { QuotationsPage }      from './pages/QuotationsPage'
import { SalesOrdersPage }     from './pages/SalesOrdersPage'
import { SalesInvoicesPage }   from './pages/SalesInvoicesPage'
import { PurchaseOrdersPage }  from './pages/PurchaseOrdersPage'
import { GoodsReceiptsPage }   from './pages/GoodsReceiptsPage'
import { EmployeesPage }       from './pages/EmployeesPage'
import { DepartmentsPage }    from './pages/DepartmentsPage'
import { PayrollPage }         from './pages/PayrollPage'
import { ChartOfAccountsPage } from './pages/ChartOfAccountsPage'
import { UsersPage }           from './pages/UsersPage'
import { LeadsPage }           from './pages/LeadsPage'
import { ManufacturingPage }   from './pages/ManufacturingPage'
import { SettingsPage }        from './pages/SettingsPage'
import { DeliveryNotesPage }   from './pages/DeliveryNotesPage'
import { SalesReturnsPage }    from './pages/SalesReturnsPage'
import { CreditNotesPage }     from './pages/CreditNotesPage'
import { PurchaseReturnsPage }        from './pages/PurchaseReturnsPage'
import { ProcurementAnalyticsPage }   from './pages/ProcurementAnalyticsPage'
import { WalkInCustomersPage }        from './pages/WalkInCustomersPage'
import { WalkInSalesPage }            from './pages/WalkInSalesPage'
import { OrderHandlingPage }          from './pages/OrderHandlingPage'
import { OrderSummaryPage }           from './pages/OrderSummaryPage'
import { MyJobsPage }                 from './pages/MyJobsPage'
import { MyRequestsPage }             from './pages/MyRequestsPage'
import { PosRegistersPage }           from './pages/PosRegistersPage'
import { PosTerminalPage }            from './pages/PosTerminalPage'
import { StockAdjustmentsPage } from './pages/StockAdjustmentsPage'
import { StockTransfersPage }  from './pages/StockTransfersPage'
import { LotsPage }            from './pages/LotsPage'
import { SerialsPage }         from './pages/SerialsPage'
import { RequisitionsPage }    from './pages/RequisitionsPage'
import { RFQsPage }            from './pages/RFQsPage'
import { OpportunitiesPage }   from './pages/OpportunitiesPage'
import { PriceListsPage }      from './pages/PriceListsPage'
import { PromotionsPage }      from './pages/PromotionsPage'
import { CommissionsPage }     from './pages/CommissionsPage'
import { BomPage }             from './pages/BomPage'
import { CarriersPage }        from './pages/CarriersPage'
import { ShipmentsPage }       from './pages/ShipmentsPage'
import { AttendancePage }      from './pages/AttendancePage'
import { LeavePage }           from './pages/LeavePage'
import { ApplicantsPage }      from './pages/ApplicantsPage'
import { AppraisalsPage }      from './pages/AppraisalsPage'
import { ReportsPage }         from './pages/ReportsPage'
import { JournalEntriesPage }  from './pages/JournalEntriesPage'
import { BankAccountsPage }    from './pages/BankAccountsPage'
import { TaxRatesPage }        from './pages/TaxRatesPage'
import { FiscalPeriodsPage }   from './pages/FiscalPeriodsPage'
import { BudgetsPage }         from './pages/BudgetsPage'
import { FixedAssetsPage }     from './pages/FixedAssetsPage'
import { ExpenseClaimsPage }   from './pages/ExpenseClaimsPage'
import { ProjectsPage }        from './pages/ProjectsPage'
import { TasksPage }           from './pages/TasksPage'
import { AuditTrailPage }      from './pages/AuditTrailPage'
import { WebhooksPage }        from './pages/WebhooksPage'
import { EmailTemplatesPage }  from './pages/EmailTemplatesPage'
import { NotificationsPage }   from './pages/NotificationsPage'
import { CustomerGroupsPage }  from './pages/CustomerGroupsPage'
import { ShiftsPage }          from './pages/ShiftsPage'
import { HolidaysPage }        from './pages/HolidaysPage'
import { DeductionRulesPage }  from './pages/DeductionRulesPage'
import { CurrenciesPage }      from './pages/CurrenciesPage'
import { PlansPage }           from './pages/PlansPage'
import { SubscriptionsPage }   from './pages/SubscriptionsPage'
import { PortalUsersPage }     from './pages/PortalUsersPage'
import { TaxFilingsPage }      from './pages/TaxFilingsPage'
import { KpiScorecardsPage }   from './pages/KpiScorecardsPage'
import { ChequesPage }         from './pages/ChequesPage'
import { EnquiriesPage }       from './pages/EnquiriesPage'
import { ReviewsPage }         from './pages/ReviewsPage'
import { AdminCountryProvider } from './context/AdminCountryContext'

// Gate the admin panel behind internal (owner + employee) login
function AdminGate({ children }: { children: ReactNode }) {
  const { user, loading, can } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  // If a user lands on the base dashboard but wasn't granted it, send them to
  // their first available page (so they never hit a dead "no access" landing).
  useEffect(() => {
    if (!user || loading) return
    const onBase = pathname === '/admin' || pathname === '/admin/'
    if (onBase && !user.isOwner && !can('dashboard')) {
      const firstKey = PAGE_RIGHTS.flatMap(g => g.items).map(i => i.key)
        .find(k => can(k) || (k === 'pos/terminal' && !!user.posRegisterId))
      // Fall back to personal screens if no full page was granted
      const target = firstKey ? `/admin/${firstKey}` : '/admin/my-jobs'
      navigate(target, { replace: true })
    }
  }, [user, loading, pathname, can, navigate])

  if (loading) return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontFamily: "'Poppins', system-ui, sans-serif" }}>Loading…</div>
  if (!user) return <AdminLoginPage />
  if (user.mustChangePassword) return <NewPasswordPage />
  return <>{children}</>
}

// All routes share the country context
export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <AdminGate>
        <AdminCountryProvider>
            <Routes>
              <Route path=""                          element={<AdminDashboard />} />
              <Route path="products"                  element={<ProductsPage />} />
              <Route path="products/:id/fields"       element={<AdminProductFields />} />
              <Route path="products/:id/jobs"         element={<AdminProductJobs />} />
              <Route path="categories"                element={<CategoriesPage />} />
              <Route path="storefront"                element={<StorefrontSettingsPage />} />
              <Route path="invoice/:orderId"          element={<InvoiceDocumentPage />} />
              <Route path="brands"                    element={<BrandsPage />} />
              <Route path="orders"                    element={<OrdersPage />} />
              <Route path="online-order-handling"     element={<OnlineOrderHandlingPage />} />
              <Route path="online-order-summary"      element={<OnlineOrderSummaryPage />} />
              <Route path="customers"                 element={<CustomersPage />} />
              <Route path="suppliers"                 element={<SuppliersPage />} />
              <Route path="stock"                     element={<StockPage />} />
              <Route path="stock-in"                  element={<StockInPage />} />
              <Route path="materials"                 element={<MaterialsPage />} />
              <Route path="warehouses"                element={<WarehousesPage />} />
              <Route path="branches"                  element={<Navigate to="/admin/warehouses" replace />} />
              <Route path="countries"                 element={<CountriesPage />} />
              <Route path="quotations"                element={<QuotationsPage />} />
              <Route path="sales-orders"              element={<SalesOrdersPage />} />
              <Route path="sales-invoices"            element={<SalesInvoicesPage />} />
              <Route path="purchase-orders"           element={<PurchaseOrdersPage />} />
              <Route path="goods-receipts"            element={<GoodsReceiptsPage />} />
              <Route path="employees"                 element={<EmployeesPage />} />
              <Route path="departments"              element={<DepartmentsPage />} />
              <Route path="payroll"                   element={<PayrollPage />} />
              <Route path="users"                     element={<UsersPage />} />
              <Route path="leads"                     element={<LeadsPage />} />
              <Route path="opportunities"             element={<OpportunitiesPage />} />
              <Route path="manufacturing-orders"      element={<ManufacturingPage />} />
              <Route path="delivery-notes"            element={<DeliveryNotesPage />} />
              <Route path="sales-returns"             element={<SalesReturnsPage />} />
              <Route path="credit-notes"              element={<CreditNotesPage />} />
              <Route path="purchase-returns"          element={<PurchaseReturnsPage />} />
              <Route path="procurement-analytics"    element={<ProcurementAnalyticsPage />} />
              <Route path="walk-in-customers"       element={<WalkInCustomersPage />} />
              <Route path="customer-groups"         element={<CustomerGroupsPage />} />
              <Route path="walk-in-sales"           element={<WalkInSalesPage />} />
              <Route path="order-handling"          element={<OrderHandlingPage />} />
              <Route path="order-summary"           element={<OrderSummaryPage />} />
              <Route path="my-jobs"                 element={<MyJobsPage />} />
              <Route path="my-requests"             element={<MyRequestsPage />} />
              <Route path="stock-adjustments"         element={<StockAdjustmentsPage />} />
              <Route path="stock-transfers"           element={<StockTransfersPage />} />
              <Route path="lots"                      element={<LotsPage />} />
              <Route path="serials"                   element={<SerialsPage />} />
              <Route path="purchase-requisitions"     element={<RequisitionsPage />} />
              <Route path="rfqs"                      element={<RFQsPage />} />
              <Route path="price-lists"               element={<PriceListsPage />} />
              <Route path="promotions"                element={<PromotionsPage />} />
              <Route path="commissions"               element={<CommissionsPage />} />
              <Route path="pos/terminal"              element={<PosTerminalPage />} />
              <Route path="pos/registers"             element={<PosRegistersPage />} />
              <Route path="bom"                       element={<BomPage />} />
              <Route path="carriers"                  element={<CarriersPage />} />
              <Route path="shipments"                 element={<ShipmentsPage />} />
              <Route path="attendance"                element={<AttendancePage />} />
              <Route path="leave"                     element={<LeavePage />} />
              <Route path="applicants"                element={<ApplicantsPage />} />
              <Route path="appraisals"                element={<AppraisalsPage />} />
              <Route path="reports"                   element={<ReportsPage />} />
              <Route path="accounts"                  element={<ChartOfAccountsPage />} />
              <Route path="journals"                  element={<JournalEntriesPage />} />
              <Route path="bank-accounts"             element={<BankAccountsPage />} />
              <Route path="tax-rates"                 element={<TaxRatesPage />} />
              <Route path="fiscal-periods"            element={<FiscalPeriodsPage />} />
              <Route path="budgets"                   element={<BudgetsPage />} />
              <Route path="assets"                    element={<FixedAssetsPage />} />
              <Route path="expenses"                  element={<ExpenseClaimsPage />} />
              <Route path="projects"                  element={<ProjectsPage />} />
              <Route path="tasks"                     element={<TasksPage />} />
              <Route path="audit"                     element={<AuditTrailPage />} />
              <Route path="webhooks"                  element={<WebhooksPage />} />
              <Route path="email-templates"           element={<EmailTemplatesPage />} />
              <Route path="notifications"             element={<NotificationsPage />} />
              <Route path="settings"                  element={<SettingsPage />} />
              <Route path="shifts"                    element={<ShiftsPage />} />
              <Route path="holidays"                  element={<HolidaysPage />} />
              <Route path="deduction-rules"           element={<DeductionRulesPage />} />
              <Route path="advances"                  element={<EmployeeAdvancesPage />} />
              <Route path="customer-payments"         element={<CustomerPaymentsPage />} />
              <Route path="supplier-payments"         element={<SupplierPaymentsPage />} />
              <Route path="currencies"                element={<CurrenciesPage />} />
              <Route path="plans"                     element={<PlansPage />} />
              <Route path="subscriptions"             element={<SubscriptionsPage />} />
              <Route path="portal-users"              element={<PortalUsersPage />} />
              <Route path="tax-filings"               element={<TaxFilingsPage />} />
              <Route path="kpi"                       element={<KpiScorecardsPage />} />
              <Route path="scheduled-reports"         element={<ScheduledReportsPage />} />
              <Route path="cheques"                   element={<ChequesPage />} />
              <Route path="enquiries"                 element={<EnquiriesPage />} />
              <Route path="reviews"                   element={<ReviewsPage />} />
            </Routes>
        </AdminCountryProvider>
      </AdminGate>
    </AdminAuthProvider>
  )
}
