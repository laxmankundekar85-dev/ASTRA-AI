import { ReactNode, useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Compass,
  Flame,
  Globe2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Orbit,
  Satellite,
  Search,
  Settings,
  Sprout,
  Sun,
  UserCheck,
  Waves,
  Wind,
  X,
} from "lucide-react";
import { astraApi } from "../services/api";
import { MissionCopilotDrawer } from "../components/MissionCopilotDrawer";
import { useRegion, REGIONS } from "../context/RegionContext";
import { useToast } from "../components/ToastProvider";
import {
  createOperatorAccount,
  DEFAULT_OPERATOR_EMAIL,
  DEFAULT_OPERATOR_PASS,
  getActiveOperator,
  signInOperator,
  signOutOperator,
  type OperatorSession,
} from "../utils/operatorAuth";

const NAV_GROUPS = [
  {
    group: "EARTH & SPACE",
    items: [
      { to: "/", label: "Overview", icon: LayoutDashboard },
      { to: "/earth-3d", label: "3D Earth Digital Twin", icon: Globe2 },
      { to: "/explorer", label: "Space Explorer", icon: Compass },
    ],
  },
  {
    group: "EARTH INTELLIGENCE",
    items: [
      { to: "/atmosphere", label: "Atmosphere AI", icon: Wind },
      { to: "/disaster", label: "Disaster AI", icon: Flame },
      { to: "/agriculture", label: "Agriculture AI", icon: Sprout },
      { to: "/ocean", label: "Ocean Intelligence", icon: Waves },
      { to: "/energy", label: "Solar & Energy AI", icon: CloudSun },
    ],
  },
  {
    group: "ORBITAL OPERATIONS",
    items: [
      { to: "/space-weather", label: "Space Weather", icon: Sun },
      { to: "/debris", label: "Space Debris Intelligence", icon: Orbit },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const QUICK_JUMP_ENTITIES = [
  { label: "Mumbai AQI & Dispersion", to: "/atmosphere", kind: "City" },
  { label: "Delhi NCR Air Quality", to: "/atmosphere", kind: "City" },
  { label: "Bhadla Solar Park (120 MW)", to: "/energy", kind: "Solar Plant" },
  { label: "Pavagada Solar Array-2 (80 MW)", to: "/energy", kind: "Solar Plant" },
  { label: "Brahmaputra Flood Event", to: "/disaster", kind: "Disaster" },
  { label: "Central India Wildfire Anomaly", to: "/disaster", kind: "Disaster" },
  { label: "Nashik Cropland Belt", to: "/agriculture", kind: "Agri Zone" },
];

export function MissionLayout({ children }: { children: ReactNode }) {
  const { region, setRegionById } = useRegion();
  const { showToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [showCopilot, setShowCopilot] = useState(false);
  const [showBell, setShowBell] = useState(false);
  const [alerts, setAlerts] = useState<Array<any>>([]);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "register">("signin");
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [operatorName, setOperatorName] = useState("");
  const [email, setEmail] = useState(DEFAULT_OPERATOR_EMAIL);
  const [password, setPassword] = useState(DEFAULT_OPERATOR_PASS);
  const [operator, setOperator] = useState<OperatorSession | null>(() => getActiveOperator());
  const [authError, setAuthError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const openHandler = () => setShowCopilot(true);
    const authModalHandler = (e: Event) => {
      const detail = (e as CustomEvent<{ reason?: string }>).detail;
      setAuthReason(detail?.reason || null);
      setAuthError("");
      setAuthMode("signin");
      setShowAuthModal(true);
    };
    const authChangedHandler = () => {
      setOperator(getActiveOperator());
    };
    window.addEventListener("astra-open-copilot", openHandler);
    window.addEventListener("astra-open-auth-modal", authModalHandler);
    window.addEventListener("astra-auth-changed", authChangedHandler);
    return () => {
      window.removeEventListener("astra-open-copilot", openHandler);
      window.removeEventListener("astra-open-auth-modal", authModalHandler);
      window.removeEventListener("astra-auth-changed", authChangedHandler);
    };
  }, []);

  // Ctrl+K / Cmd+K global command search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Fetch unread alerts once on mount for Bell badge
  useEffect(() => {
    astraApi
      .getDashboard()
      .then((d: any) => setAlerts(d.alerts || []))
      .catch(() => { });
  }, []);

  // Trigger resize event after sidebar collapse so CesiumJS/MapLibre/Three canvases reflow
  useEffect(() => {
    const t = window.setTimeout(() => {
      window.dispatchEvent(new Event("resize"));
    }, 230);
    return () => window.clearTimeout(t);
  }, [collapsed]);

  const q = searchQuery.trim().toLowerCase();
  const searchResults = q
    ? [
      ...ALL_NAV_ITEMS.filter((n) => n.label.toLowerCase().includes(q)).map((n) => ({
        label: n.label,
        to: n.to,
        kind: "Module",
      })),
      ...QUICK_JUMP_ENTITIES.filter((e) => e.label.toLowerCase().includes(q)),
    ].slice(0, 7)
    : [];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchResults.length > 0) {
      navigate(searchResults[0].to);
      setSearchQuery("");
      setSearchFocused(false);
    }
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const result =
      authMode === "signin"
        ? signInOperator(email, password)
        : createOperatorAccount(operatorName, email, password);

    if (!result.ok) {
      setAuthError(result.error);
      return;
    }

    setOperator(result.session);
    setShowAuthModal(false);
    setAuthReason(null);
    showToast(
      authMode === "signin"
        ? `Signed in as ${result.session.name}`
        : `Operator account created for ${result.session.name}`
    );
  };

  const handleLogout = () => {
    signOutOperator();
    setOperator(null);
    setShowProfileMenu(false);
    showToast("Signed out — Public Explorer mode active", "info");
  };

  const activeItem =
    location.pathname === "/settings"
      ? { label: "Settings" }
      : ALL_NAV_ITEMS.find((i) => i.to === location.pathname) || ALL_NAV_ITEMS[0];

  return (
    <div className="min-h-dvh flex bg-[#F3F6FA] text-[#172B43]">
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-[#061321]/50 backdrop-blur-xs z-30 lg:hidden"
        />
      )}

      {/* Deep Navy Sidebar (#10243A) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-[#10243A] text-white flex flex-col justify-between transition-all duration-200 shadow-xl shrink-0 ${collapsed ? "w-20" : "w-64"
          } ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#1E3B5A]">
            <button onClick={() => navigate("/")} className="flex items-center gap-2.5 text-left min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#183350] border border-[#27496D] flex items-center justify-center shrink-0">
                <Satellite className="w-4 h-4 text-[#E5AD43]" />
              </div>
              {!collapsed && (
                <div className="truncate">
                  <div className="font-display font-bold text-base leading-none text-white">
                    ASTRA <span className="text-[#2878C7]">AI</span>
                  </div>
                  <div className="text-[10px] font-mono text-[#AAB9CA] mt-1 tracking-wider">MISSION CONTROL</div>
                </div>
              )}
            </button>
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:flex p-1.5 rounded-lg text-[#AAB9CA] hover:text-white hover:bg-[#17314D]"
              title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-[#AAB9CA] hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {!collapsed && (
              <div className="xl:hidden space-y-2 pb-3 border-b border-[#1E3B5A]">
                <form onSubmit={handleSearch} className="sm:hidden relative">
                  <Search className="w-3.5 h-3.5 text-[#7E95AE] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Jump to module..."
                    className="w-full bg-[#17314D] border border-[#27496D] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-[#7E95AE] focus:outline-none focus:border-[#2878C7]"
                  />
                </form>
                <div className="flex items-center gap-1.5 bg-[#17314D] border border-[#27496D] rounded-lg px-2.5 py-1.5 text-xs">
                  <MapPin className="w-3.5 h-3.5 text-[#20A69A] shrink-0" />
                  <select
                    value={region.id}
                    onChange={(e) => {
                      setRegionById(e.target.value);
                      const chosen = REGIONS.find((r) => r.id === e.target.value);
                      if (chosen) showToast(`Region context: ${chosen.label}`, "info");
                    }}
                    className="w-full bg-transparent text-white focus:outline-none text-xs font-medium"
                  >
                    {REGIONS.map((r) => (
                      <option key={r.id} value={r.id} className="text-[#172B43]">
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            {NAV_GROUPS.map((grp) => (
              <div key={grp.group}>
                {!collapsed && (
                  <div className="px-3 mb-1.5 text-[10px] font-semibold tracking-widest text-[#7E95AE]">
                    {grp.group}
                  </div>
                )}
                <div className="space-y-1">
                  {grp.items.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      onClick={() => setSidebarOpen(false)}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${isActive
                          ? "bg-gradient-to-r from-[#2878C7] to-[#20A69A] text-white shadow-md shadow-[#0868C5]/25"
                          : "text-[#CBD5E1] hover:text-white hover:bg-[#17314D]"
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="px-3 pt-2 border-t border-[#1E3B5A]">
          <NavLink
            to="/settings"
            onClick={() => setSidebarOpen(false)}
            title={collapsed ? "Settings" : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${isActive
                ? "bg-gradient-to-r from-[#2878C7] to-[#20A69A] text-white shadow-md shadow-[#0868C5]/25"
                : "text-[#CBD5E1] hover:text-white hover:bg-[#17314D]"
              }`
            }
          >
            <Settings className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">Settings</span>}
          </NavLink>
        </div>

        {!collapsed && (
          <div className="p-3.5 m-3 rounded-xl bg-[#17314D] border border-[#27496D] text-[11px]">
            <div className="flex items-center justify-between text-white font-medium">
              <span>Provenance Guard</span>
              <span className="inline-flex items-center gap-1 text-[#20A69A]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#20A69A]" />
                Active
              </span>
            </div>
            <p className="text-[10px] text-[#AAB9CA] mt-1 leading-relaxed">
              100% Live Public Space & Earth Telemetry • Fail-Closed Guard.
            </p>
          </div>
        )}
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 lg:px-7 bg-white/90 backdrop-blur-md border-b border-[#D8E1EB] flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#D8E1EB] bg-[#F7F9FC] text-[#172B43]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#536579] uppercase tracking-wider truncate max-w-[140px] sm:max-w-[200px] md:max-w-none">
                {activeItem.label}
              </div>
            </div>

            {/* Global Command Search (Ctrl+K) */}
            <form onSubmit={handleSearch} className="relative hidden sm:block w-56 lg:w-72">
              <Search className="w-4 h-4 text-[#8291A3] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search modules, cities... (Ctrl+K)"
                className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl pl-9 pr-3 py-1.5 text-xs text-[#172B43] placeholder:text-[#8291A3] focus:outline-none focus:border-[#2878C7]"
              />
              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-10 bg-white border border-[#D8E1EB] rounded-xl shadow-xl py-1.5 z-50">
                  {searchResults.map((res, idx) => (
                    <button
                      key={`${res.to}-${idx}`}
                      type="button"
                      onMouseDown={() => {
                        navigate(res.to);
                        setSearchQuery("");
                        setSearchFocused(false);
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-[#F7F9FC] flex items-center justify-between"
                    >
                      <span className="font-medium text-[#172B43]">{res.label}</span>
                      <span className="text-[10px] font-semibold text-[#2878C7]">{res.kind}</span>
                    </button>
                  ))}
                </div>
              )}
            </form>
          </div>

          <div className="flex items-center gap-2">
            {/* Active Region Selector */}
            <div className="hidden xl:flex items-center gap-1.5 bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-1.5 text-xs">
              <MapPin className="w-3.5 h-3.5 text-[#2878C7]" />
              <select
                value={region.id}
                onChange={(e) => {
                  setRegionById(e.target.value);
                  const chosen = REGIONS.find((r) => r.id === e.target.value);
                  if (chosen) showToast(`Region context: ${chosen.label}`, "info");
                }}
                className="bg-transparent text-[#172B43] focus:outline-none text-xs font-medium"
              >
                {REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => navigate("/")}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#269B70]/10 border border-[#269B70]/30 text-[#1D7D59] text-xs font-medium hover:bg-[#269B70]/15"
            >
              <span className="w-2 h-2 rounded-full bg-[#269B70] animate-pulse" />
              <span>Providers Ready</span>
            </button>

            {/* Notification Bell -> Scroll to Active Intelligence Alerts on Overview */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowBell((b) => !b);
                  navigate("/#active-intelligence-alerts");
                  window.dispatchEvent(new Event("astra-scroll-alerts"));
                }}
                className="relative p-2 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-[#536579] hover:text-[#2878C7] hover:border-[#2878C7]/40"
                title="Active Intelligence Alerts"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D95C63] text-white text-[10px] font-bold flex items-center justify-center">
                    {alerts.length}
                  </span>
                )}
              </button>
              {showBell && (
                <div className="absolute right-0 top-11 w-[min(20rem,calc(100vw-2rem))] bg-white border border-[#D8E1EB] rounded-2xl shadow-xl p-3.5 z-50 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[#172B43]">
                    <span>Active Intelligence Alerts ({alerts.length})</span>
                    <button onClick={() => setShowBell(false)} className="text-[#536579] hover:text-[#172B43]">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {alerts.slice(0, 4).map((a) => (
                      <div key={a.id} className="p-2.5 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] text-xs">
                        <div className="flex justify-between text-[10px] font-bold">
                          <span className="uppercase text-[#2878C7]">{a.module}</span>
                          <span className="text-[#D95C63]">{a.severity}</span>
                        </div>
                        <div className="font-semibold text-[#172B43] mt-0.5">{a.title}</div>
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      setShowBell(false);
                      navigate("/#active-intelligence-alerts");
                      window.dispatchEvent(new Event("astra-scroll-alerts"));
                    }}
                    className="w-full py-1.5 rounded-xl bg-[#2878C7] text-white text-xs font-semibold"
                  >
                    Jump to Active Intelligence Alerts
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => navigate("/settings")}
              className={`p-2 rounded-xl border transition ${location.pathname === "/settings"
                  ? "bg-[#2878C7] border-[#0868C5] text-white"
                  : "bg-[#F7F9FC] border-[#D8E1EB] text-[#536579] hover:text-[#2878C7] hover:border-[#2878C7]/40"
                }`}
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              onClick={() => setShowCopilot(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold shadow-sm transition"
            >
              <Bot className="w-3.5 h-3.5 text-[#20A69A]" />
              <span className="hidden md:inline">ASTRA Mission Commander</span>
            </button>

            {/* Sign In / Operator Profile Pill */}
            <div className="relative">
              {operator ? (
                <button
                  onClick={() => setShowProfileMenu((p) => !p)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#10243A] hover:bg-[#17314D] text-white text-xs font-semibold shadow-sm border border-[#27496D] transition"
                >
                  <UserCheck className="w-3.5 h-3.5 text-[#20A69A]" />
                  <span className="hidden sm:inline max-w-[120px] truncate">{operator.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#20A69A]/20 text-[#20A69A] text-[9px] font-bold tracking-wider">
                    OPERATOR
                  </span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    setAuthReason(null);
                    setAuthError("");
                    setShowAuthModal(true);
                  }}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white text-xs font-semibold shadow-sm transition"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign In</span>
                </button>
              )}
              {operator && showProfileMenu && (
                <div className="absolute right-0 top-11 w-56 bg-white border border-[#D8E1EB] rounded-xl shadow-xl p-2 z-50 text-xs">
                  <div className="px-2.5 py-2 border-b border-[#D8E1EB]">
                    <div className="font-bold text-[#172B43] truncate">{operator.name}</div>
                    <div className="text-[10px] text-[#536579] truncate">{operator.email}</div>
                    <div className="text-[10px] font-semibold text-[#269B70] mt-0.5">
                      Authenticated Operator
                    </div>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full mt-1 px-2.5 py-2 rounded-lg text-left text-[#D95C63] hover:bg-[#F7F9FC] font-semibold flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 lg:p-7 overflow-x-hidden max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      <MissionCopilotDrawer
        open={showCopilot}
        onClose={() => setShowCopilot(false)}
        currentRoute={location.pathname}
        selectedLocation={region.label}
      />

      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-[#061321]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="glass-panel-elevated w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-display font-bold text-[#172B43]">
                ASTRA Mission Control {authMode === "signin" ? "Sign-In" : "Operator Registration"}
              </h2>
              <button onClick={() => setShowAuthModal(false)} className="text-[#536579] hover:text-[#172B43]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {authReason && (
              <div className="mb-3 p-2.5 rounded-xl bg-[#2878C7]/10 border border-[#2878C7]/30 text-xs font-medium text-[#0868C5]">
                {authReason}
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] mb-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signin");
                  setAuthError("");
                }}
                className={`py-1.5 rounded-lg transition ${authMode === "signin" ? "bg-[#2878C7] text-white" : "text-[#536579] hover:text-[#172B43]"
                  }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthError("");
                }}
                className={`py-1.5 rounded-lg transition ${authMode === "register" ? "bg-[#2878C7] text-white" : "text-[#536579] hover:text-[#172B43]"
                  }`}
              >
                Create Operator Account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === "register" && (
                <div>
                  <label className="block text-xs font-medium text-[#536579] mb-1">Operator Name</label>
                  <input
                    type="text"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="e.g. Dr. Aditi Rao"
                    className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-sm text-[#172B43] focus:outline-none focus:border-[#2878C7]"
                    required
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#536579] mb-1">Operator Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="commander@astra-ai.org"
                  className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-sm text-[#172B43] focus:outline-none focus:border-[#2878C7]"
                  required
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[#536579]">Password</label>
                  {authMode === "signin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(DEFAULT_OPERATOR_EMAIL);
                        setPassword(DEFAULT_OPERATOR_PASS);
                        setAuthError("");
                      }}
                      className="text-[11px] font-medium text-[#2878C7] hover:underline"
                    >
                      Quick Fill Operator Credentials
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#F7F9FC] border border-[#D8E1EB] rounded-xl px-3 py-2 text-sm text-[#172B43] focus:outline-none focus:border-[#2878C7]"
                  required
                />
              </div>
              {authError && (
                <p className="text-xs text-[#B4232C] bg-[#D95C63]/10 border border-[#D95C63]/30 rounded-lg px-2.5 py-1.5">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#2878C7] hover:bg-[#0868C5] text-white font-semibold text-sm transition"
              >
                {authMode === "signin" ? "Authenticate Operator Session" : "Create & Sign In Operator"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
