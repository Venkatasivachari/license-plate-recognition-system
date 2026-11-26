import { Activity, BarChart3, Bike, Car, CarFront, CheckCircle2, ChevronDown, CircleAlert, ClipboardList, Download, Eye, EyeOff, FileBarChart, Gauge, KeyRound, List, LockKeyhole, MessageSquareWarning, Moon, Plus, Search, Settings, ShieldCheck, ShieldX, Sun, Ticket, Truck, UserPlus, Video, VideoOff, X, XCircle } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { getStoredTheme, subscribeTheme, toggleTheme } from "./theme";
import { formatVisitDuration, formatVisitTimestamp } from "./services/visitFormatting";
import { apiLogin, apiLogout, blockVehicle, clearDemoData, completePasswordReset, createComplaint, createInvitation, createPermission, createVehicle, ensureDemoAccounts, evaluateAccessSync, fetchCollectionFromAPI, fetchCustomerPortalData, generateCustomerCode, getAccessToken, getCollection, getComplaints, getPasswordResetRequests, getPasswordResetSession, getPasswordResetStatus, getPlateContextAPI, getSettings, getVehicleDetections, getVehicles, getVehiclesSync, isIndianPlateFormat, markAlertRead, normalizePlate, requestPasswordReset, resetAdminPassword, resolvePasswordReset, savePasswordResetSession, saveSetting, searchVehiclesSync, seedDemoData, syncBackendData, updateComplaintStatus } from "./services/localStorageService";
import "./styles.css";
import "./styles.theme.css";

const navGroups = [
  {
    title: "Live Operations",
    items: [
      { id: "Dashboard", label: "Dashboard", icon: BarChart3 },
      { id: "Live Monitoring", label: "Live Monitoring", icon: Video, badge: "AI" },
      { id: "Vehicle Verification Center", label: "Verification Center", icon: Search },
    ],
  },
  {
    title: "Fleet & Access",
    items: [
      { id: "Vehicles", label: "Vehicle Registry", icon: CarFront },
      { id: "Register Vehicle", label: "Register Vehicle", icon: UserPlus },
      { id: "Permissions", label: "Access Permissions", icon: ShieldCheck },
      { id: "Invitations", label: "Visitor Passes", icon: Ticket },
      { id: "Visit History", label: "Visit Logs", icon: ClipboardList },
    ],
  },
  {
    title: "Security & Intel",
    items: [
      { id: "Alerts", label: "Security Alerts", icon: CircleAlert },
      { id: "Analytics", label: "Analytics & Trends", icon: Gauge },
      { id: "Reports", label: "Export Reports", icon: FileBarChart },
    ],
  },
  {
    title: "System & Support",
    items: [
      { id: "Complaints", label: "Support & Issues", icon: MessageSquareWarning },
      { id: "Password Requests", label: "Reset Requests", icon: KeyRound },
      { id: "Settings", label: "Diagnostics", icon: Settings },
    ],
  },
];

const navItems = navGroups.flatMap((group) => group.items.map((item) => item.id));
const navIcons = Object.fromEntries(navGroups.flatMap((group) => group.items.map((item) => [item.id, item.icon])));
const adminNavMap = {
  "/dashboard": "Dashboard",
  "/live-monitoring": "Live Monitoring",
  "/vehicles": "Vehicles",
  "/register-vehicle": "Register Vehicle",
  "/permissions": "Permissions",
  "/invitations": "Invitations",
  "/visit-history": "Visit History",
  "/vehicle-verification-center": "Vehicle Verification Center",
  "/alerts": "Alerts",
  "/password-requests": "Password Requests",
  "/complaints": "Complaints",
  "/analytics": "Analytics",
  "/reports": "Reports",
  "/settings": "Settings",
};
const routeFromPage = Object.fromEntries(Object.entries(adminNavMap).map(([path, label]) => [label, path]));
const customerRouteMap = {
  "/customer": "Dashboard",
  "/customer/dashboard": "Dashboard",
  "/customer/vehicles": "Vehicles",
  "/customer/invitations": "Invitations",
  "/customer/history": "History",
  "/customer/complaints": "Complaints",
  "/customer/alerts": "Alerts",
  "/customer/reports": "Reports",
  "/customer/settings": "Settings",
  "/customer/backup": "Backup",
};
const customerPathForSection = Object.fromEntries(Object.entries(customerRouteMap).map(([path, section]) => [section, path === "/customer" ? "/customer/dashboard" : path]));
const sameOrigin = import.meta.env.DEV && typeof window !== "undefined" ? window.location.origin : null;
const apiUrl = import.meta.env.VITE_API_URL || sameOrigin || "http://localhost:4000";
const aiUrl = import.meta.env.VITE_AI_URL || (sameOrigin ? `${sameOrigin}/ai` : "http://localhost:5001");
const aiEnabled = import.meta.env.VITE_ENABLE_AI !== "false";
const cls = (status = "UNKNOWN") => status.toLowerCase().replaceAll("_", "-");
const clock = (value) => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const upper = (value) => String(value ?? "-").toUpperCase();
const isEmailLikeIdentity = (value) => /[@._+]/.test(String(value || ""));
const normalizeCustomerLoginInput = (value) => isEmailLikeIdentity(value) ? String(value).toLowerCase() : String(value).toUpperCase();
const detectionTime = (event) => {
  const value = Date.parse(event?.timestamp || event?.detected_at || event?.detectedAt || "");
  return Number.isFinite(value) ? value : 0;
};
const mergeDetectionRows = (current, incoming) => {
  const rows = new Map((current || []).filter((event) => event?.id).map((event) => [event.id, event]));
  for (const event of incoming || []) {
    if (!event?.id) continue;
    const previous = rows.get(event.id);
    if (!previous || detectionTime(event) >= detectionTime(previous)) rows.set(event.id, event);
  }
  return [...rows.values()].sort((left, right) => detectionTime(right) - detectionTime(left)).slice(0, 1000);
};
const getRecordLocation = (record) => {
  const firstValue = (...values) => values.map((value) => String(value || "").trim()).find((value) => value && !["-", "UNKNOWN", "N/A"].includes(value.toUpperCase()));
  const site = firstValue(record?.siteName, record?.site_name, record?.site, record?.houseNo, record?.house_no, record?.ownerHouseNo, record?.owner_house_no);
  if (site) return { label: "Site", value: site };
  const plate = normalizePlate(record?.plateNumber || record?.plate_number || record?.plate);
  if (plate) {
    const vehicle = getVehiclesSync().find((item) => normalizePlate(item.plateNumber || item.plate_number) === plate);
    const vehicleSite = firstValue(vehicle?.houseNo, vehicle?.house_no);
    if (vehicleSite) return { label: "Site", value: vehicleSite };
  }
  const location = firstValue(record?.location, record?.area, record?.destination, record?.destination_unit);
  if (location) return { label: "Location", value: location };
  return null;
};
const resolveAccessBasis = (event) => {
  const status = String(event?.decisionStatus || event?.decision_status || event?.status || "UNKNOWN").toUpperCase();
  const decision = String(event?.decision || "UNKNOWN").toUpperCase();
  const reason = String(event?.accessReason || event?.decisionReason || event?.decision_reason || "");
  const tone = decision === "UNAUTHORIZED" ? "unauthorized" : decision === "UNKNOWN" ? "unknown" : "authorized";
  if (status === "INVITATION_ACTIVE" || (event?.invitation_id && decision === "AUTHORIZED")) {
    return { label: "Invitation-based", tone };
  }
  if (status.startsWith("INVITATION_")) {
    return { label: "Invitation not valid", tone: "unauthorized" };
  }
  if (status === "PERMISSION_VALID" || (/permission/i.test(reason) && decision === "AUTHORIZED")) {
    return { label: "Permission-based", tone };
  }
  if (status.startsWith("PERMISSION_")) {
    return { label: "Permission not valid", tone: "unauthorized" };
  }
  if (status === "REGISTERED" || (/registered vehicle/i.test(reason) && decision === "AUTHORIZED")) {
    return { label: "Registration-based", tone };
  }
  if (status === "UNREGISTERED") {
    return { label: "Unknown / unregistered", tone: tone === "authorized" ? "unauthorized" : tone };
  }
  if (["OCR_FAILED", "OCR_UNCERTAIN", "INVALID_PLATE", "UNKNOWN", "NO_PLATE", "NO_VEHICLE"].includes(status) || decision === "UNKNOWN") {
    return { label: "Unknown / OCR uncertain", tone: "unknown" };
  }
  if (decision === "UNAUTHORIZED" || ["BLOCKED", "EXPIRED", "UNAUTHORIZED"].includes(status)) {
    return { label: "No valid authorization", tone: "unauthorized" };
  }
  if (decision === "AUTHORIZED") {
    return { label: "Authorized (source unavailable)", tone: "authorized" };
  }
  return { label: "Unknown", tone: "unknown" };
};
const normalizeLiveEvent = (event) => {
  const plateNumber = String(event.plateNumber || event.plate || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const timestamp = event.timestamp || event.detected_at || event.detectedAt || new Date().toISOString();
  const vehicle = plateNumber ? getVehiclesSync().find((item) => normalizePlate(item.plateNumber || item.plate_number) === plateNumber) : null;
  const genericStatuses = new Set(["UNKNOWN", "NO_VEHICLE", "NO_PLATE", "OCR_FAILED", "OCR_UNCERTAIN", "INVALID_PLATE", "AI_ERROR"]);
  const rawStatus = String(event.status || "").toUpperCase();
  const accessNotVerified = !isIndianPlateFormat(plateNumber) || event.format_valid === false
    || ["NO_VEHICLE", "NO_PLATE", "OCR_FAILED", "OCR_UNCERTAIN", "INVALID_PLATE"].includes(rawStatus);
  const allowAccessLookup = !accessNotVerified && (!rawStatus || genericStatuses.has(rawStatus));
  const access = allowAccessLookup ? evaluateAccessSync(plateNumber, timestamp) : null;
  const rawVehicleType = String(event.vehicleType || event.vehicle_type || "").trim();
  const rawOwner = String(event.owner || event.ownerName || "").trim();
  const rawPurpose = String(event.purpose || "").trim();
  const isGenericVehicleType = !rawVehicleType || /plate|inspection|unknown|n\/a/.test(rawVehicleType.toLowerCase());
  const isGenericOwner = !rawOwner || /n\/a|unknown/.test(rawOwner.toLowerCase());
  const isGenericPurpose = !rawPurpose || /n\/a|unknown/.test(rawPurpose.toLowerCase());
  const ocrConfidence = Number.isFinite(Number(event.ocrConfidence ?? event.ocr_confidence)) ? Number(event.ocrConfidence ?? event.ocr_confidence) : 0;
  const preferredStatus = (vehicle || access?.vehicle) && (genericStatuses.has(String(event.status || "").toUpperCase()) || !String(event.status || "").trim()) ? (access?.status || vehicle?.status || "AUTHORIZED") : (event.status || access?.status || "UNKNOWN");
  const preferredDecision = (vehicle || access?.vehicle) && (genericStatuses.has(String(event.decision || "").toUpperCase()) || !String(event.decision || "").trim()) ? (access?.decision || vehicle?.status === "BLOCKED" ? "UNAUTHORIZED" : "AUTHORIZED") : (event.decision || access?.decision || "UNKNOWN");
  const status = preferredStatus;
  const decision = ["PERMISSION_VALID", "REGISTERED", "INVITATION_ACTIVE", "AUTHORIZED", "TEMPORARY"].includes(status) ? "AUTHORIZED" : ["UNAUTHORIZED", "BLOCKED", "EXPIRED", "UNREGISTERED", "PERMISSION_BLOCKED", "PERMISSION_EXPIRED", "INVITATION_BLOCKED", "INVITATION_EXPIRED", "OCR_FAILED", "OCR_UNCERTAIN"].includes(status) ? (status === "OCR_FAILED" || status === "OCR_UNCERTAIN" ? "UNKNOWN" : "UNAUTHORIZED") : preferredDecision;
  return {
    ...event,
    id: event.id || `LIVE-${Date.now()}`,
    plateNumber,
    make: vehicle?.make || vehicle?.vehicle_make || event.make || "",
    model: vehicle?.model || vehicle?.vehicle_model || event.model || "",
    vehicleType: isGenericVehicleType ? (vehicle?.vehicleType || access?.vehicle?.vehicleType || "Unknown") : rawVehicleType,
    status,
    decision,
    ocrConfidence,
    owner: isGenericOwner ? (vehicle?.ownerName || access?.vehicle?.ownerName || "Unknown") : rawOwner,
    purpose: isGenericPurpose ? (vehicle?.purpose || access?.invitation?.purpose || access?.vehicle?.purpose || "Unknown") : rawPurpose,
    invitationStatus: event.invitation_id || access?.invitation || vehicle?.invitationStatus ? "ACTIVE" : "NONE",
    accessReason: accessNotVerified
      ? (plateNumber ? "Plate could not be verified; access was not checked." : "No readable plate to check access")
      : event.reason || event.decision_reason || event.decisionReason || access?.reason,
    siteName: event.siteName || event.site_name || event.site || vehicle?.houseNo || vehicle?.house_no || access?.vehicle?.houseNo || access?.vehicle?.house_no || "",
    cameraId: event.cameraId || event.camera_id || "",
    timestamp,
    source: event.source || "REAL"
  };
};

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem("nexplate-current-user");
    if (!raw) return null;
    const user = JSON.parse(raw);
    if (user && Object.hasOwn(user, "password")) {
      delete user.password;
      localStorage.setItem("nexplate-current-user", JSON.stringify(user));
    }
    return user;
  } catch {
    return null;
  }
};

function useDebouncedValue(value, delay = 200) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedValue(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

function App() {
  const [currentUser, setCurrentUser] = useState(() => readStoredUser());

  useEffect(() => {
    ensureDemoAccounts();
  }, []);

  useEffect(() => {
    const rootElement = document.getElementById("root");
    if (!rootElement) return undefined;
    let frame = 0;
    const addMobileTableLabels = () => {
      frame = 0;
      rootElement.querySelectorAll(".table-wrap table").forEach((table) => {
        const labels = Array.from(table.querySelectorAll("thead th"), (cell) => cell.textContent.trim());
        table.querySelectorAll("tbody tr").forEach((row) => {
          Array.from(row.cells).forEach((cell, index) => {
            if (labels[index]) cell.dataset.label = labels[index];
          });
        });
      });
    };
    const scheduleLabels = () => {
      if (!frame) frame = window.requestAnimationFrame(addMobileTableLabels);
    };
    scheduleLabels();
    const observer = new MutationObserver(scheduleLabels);
    observer.observe(rootElement, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!currentUser) {
      localStorage.removeItem("nexplate-current-user");
      return;
    }
    localStorage.setItem("nexplate-current-user", JSON.stringify(currentUser));
  }, [currentUser]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginScreen onLogin={setCurrentUser} />} />
        <Route path="/*" element={<ProtectedApp currentUser={currentUser} setCurrentUser={setCurrentUser} />} />
      </Routes>
    </BrowserRouter>
  );
}

function ProtectedApp({ currentUser, setCurrentUser }) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!currentUser) {
      navigate("/login", { replace: true });
      return;
    }
    if (currentUser.role === "CUSTOMER") {
      if (location.pathname === "/login" || location.pathname === "/") {
        navigate("/customer/dashboard", { replace: true });
      } else if (!Object.hasOwn(customerRouteMap, location.pathname)) {
        navigate("/customer/dashboard", { replace: true });
      }
      return;
    }
    if (location.pathname === "/login" || location.pathname === "/" || location.pathname.startsWith("/customer")) {
      navigate("/dashboard", { replace: true });
      return;
    }
    if (!adminNavMap[location.pathname]) {
      navigate("/dashboard", { replace: true });
    }
  }, [currentUser, location.pathname, navigate]);

  const page = adminNavMap[location.pathname] || "Dashboard";
  const [vehicles, setVehicles] = useState([]);
  const [detections, setDetections] = useState([]);
  const [currentDetection, setCurrentDetection] = useState(null);
  const [liveFrame, setLiveFrame] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [pendingResetCount, setPendingResetCount] = useState(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query);
  const [toast, setToast] = useState("");
  const [selectedPlate, setSelectedPlate] = useState("");
  const [manualLookup, setManualLookup] = useState(false);
  const [aiOnline, setAiOnline] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!currentUser || currentUser.role !== "ADMIN") {
      setPendingResetCount(0);
      return undefined;
    }

    let active = true;
    const refreshPendingCount = async () => {
      try {
        const requests = await getPasswordResetRequests();
        if (active) setPendingResetCount(requests.filter((item) => String(item.status).toUpperCase() === "PENDING").length);
      } catch (error) {
        if (active) console.error("Could not refresh password reset request count:", error);
      }
    };
    void refreshPendingCount();
    const timer = window.setInterval(() => void refreshPendingCount(), 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [currentUser]);

  const handleLogout = () => {
    apiLogout();
    setCurrentUser(null);
    navigate("/login", { replace: true });
  };

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (currentUser.role === "CUSTOMER") {
    return <CustomerDashboard account={currentUser} onLogout={handleLogout} location={location} navigate={navigate} />;
  }

  const refresh = () => {
    const detectionRows = mergeDetectionRows([], (getCollection("detections") || []).map((item) => normalizeLiveEvent(item)));
    setVehicles(getVehiclesSync());
    setDetections((current) => mergeDetectionRows(current, detectionRows));
    if (detectionRows[0]) setCurrentDetection((current) => !current || detectionTime(detectionRows[0]) >= detectionTime(current) ? detectionRows[0] : current);
    setAlerts(getCollection("alerts"));
    setComplaints(getCollection("complaints"));
    setCameraOn(Boolean(getSettings().cameraEnabled));
  };
  useEffect(() => { seedDemoData(); refresh(); const update = () => refresh(); window.addEventListener("local-data-change", update); return () => window.removeEventListener("local-data-change", update); }, []);
  useEffect(() => { if (!cameraOn) setLiveFrame(null); }, [cameraOn]);
  useEffect(() => {
    if (!currentUser || !aiEnabled) return undefined;
    let stopped = false;
    let misses = 0;
    const probe = async () => {
      try { const controller = new AbortController(); const timeout = window.setTimeout(() => controller.abort(), 8000); const response = await fetch(`${aiUrl}/health`, { signal: controller.signal }); window.clearTimeout(timeout); if (!stopped) { misses = 0; setAiOnline(response.ok); } } catch { if (!stopped && ++misses >= 2) setAiOnline(false); }
    };
    probe();
    const timer = window.setInterval(probe, 5000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [currentUser]);
  useEffect(() => { if (!currentUser) return; clearDemoData(); refresh(); syncBackendData().then(refresh).catch(() => { }); }, [currentUser]);
  useEffect(() => { if (!currentUser) return undefined; let socket; let closed = false; let retry = 0; let timer = 0; const connect = () => { const token = getAccessToken(); if (!token || closed) return; try { socket = new WebSocket(`${apiUrl.replace("http", "ws")}/api?token=${encodeURIComponent(token)}`); } catch { timer = window.setTimeout(connect, 5000); return; } socket.onmessage = ({ data }) => { try { const message = JSON.parse(data); if (message.type === "snapshot") { const snapshot = (message.data || []).map(normalizeLiveEvent); setDetections((current) => mergeDetectionRows(current, snapshot)); const newest = mergeDetectionRows([], snapshot)[0]; if (newest) setCurrentDetection((current) => !current || detectionTime(newest) >= detectionTime(current) ? newest : current); return; } if (message.type === "vehicle_detected") { const event = normalizeLiveEvent(message.data); setDetections((current) => mergeDetectionRows(current, [event])); setCurrentDetection((current) => !current || detectionTime(event) >= detectionTime(current) ? event : current); Promise.all([fetchCollectionFromAPI("detections"), fetchCollectionFromAPI("visits"), fetchCollectionFromAPI("alerts")]).catch(() => { }); } } catch { } }; socket.onopen = () => { retry = 0; }; socket.onclose = () => { if (!closed) { retry += 1; timer = window.setTimeout(connect, Math.min(1000 * 2 ** retry, 15000)); } }; socket.onerror = () => { try { socket.close(); } catch { } }; }; connect(); return () => { closed = true; if (timer) window.clearTimeout(timer); if (socket) socket.close(); }; }, [currentUser]);
  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(""), 2400); };
  const toggleCamera = () => { const value = !cameraOn; saveSetting({ cameraEnabled: value }); setCameraOn(value); notify(`Camera turned ${value ? "ON" : "OFF"}`); };
  const isToday = (value) => { const date = new Date(value); const today = new Date(); return Number.isFinite(date.getTime()) && date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate(); };
  const todayDetections = detections.filter((event) => isToday(event.timestamp || event.detected_at));
  const allVisits = getCollection("visits");
  const unreadAlertCount = alerts.filter((item) => !(item.read || item.isRead || item.is_read)).length;
  const openComplaintCount = complaints.filter((item) => String(item.status || "").toUpperCase() === "OPEN").length;
  const inReviewComplaintCount = complaints.filter((item) => String(item.status || "").toUpperCase() === "IN_REVIEW").length;
  const unresolvedComplaintCount = openComplaintCount + inReviewComplaintCount;
  const stats = { total: todayDetections.length, vehicles: vehicles.length, visits: allVisits.filter((visit) => isToday(visit.entryTime || visit.entry_time || visit.timestamp)).length, authorized: todayDetections.filter((x) => ["AUTHORIZED", "TEMPORARY", "PERMISSION_VALID", "REGISTERED", "INVITATION_ACTIVE"].includes(x.status) || x.decision === "AUTHORIZED").length, unauthorized: todayDetections.filter((x) => ["UNAUTHORIZED", "UNREGISTERED", "PERMISSION_BLOCKED", "PERMISSION_EXPIRED", "INVITATION_BLOCKED", "INVITATION_EXPIRED", "BLOCKED", "EXPIRED"].includes(x.status) || x.decision === "UNAUTHORIZED").length, unknown: todayDetections.filter((x) => ["UNKNOWN", "OCR_FAILED", "OCR_UNCERTAIN", "INVALID_PLATE"].includes(x.status)).length, inside: allVisits.filter((x) => !(x.exitTime || x.exit_time)).length };
  const nav = (value) => {
    if (value === "Vehicles") setSelectedPlate("");
    const target = routeFromPage[value] || "/dashboard";
    navigate(target, { replace: false });
  };
  const handleLiveDetection = (event) => {
    if (!event?.id) return;
    const plate = normalizePlate(event.plateNumber || event.plate);
    if (!isIndianPlateFormat(plate)) return;
    const access = evaluateAccessSync(plate, event.timestamp || new Date());
    const registeredVehicle = getVehiclesSync().find((item) => normalizePlate(item.plateNumber || item.plate_number) === plate) || access.vehicle || null;
    const normalized = normalizeLiveEvent({
      ...event,
      plateNumber: plate,
      ownerName: event.ownerName || (event.owner && event.owner !== "N/A" ? event.owner : "") || registeredVehicle?.ownerName || access.vehicle?.ownerName || "Unknown",
      purpose: event.purpose && event.purpose !== "N/A" ? event.purpose : access.invitation?.purpose || registeredVehicle?.purpose || access.vehicle?.purpose || "Unknown",
      vehicleType: registeredVehicle?.vehicleType || access.vehicle?.vehicleType || event.vehicleType || "Unknown",
      reason: event.accessReason || access.reason,
    });
    const finalEvent = registeredVehicle ? {
      ...normalized,
      owner: registeredVehicle.ownerName || normalized.owner || "Unknown",
      ownerName: registeredVehicle.ownerName || normalized.ownerName || "Unknown",
      vehicleType: registeredVehicle.vehicleType || normalized.vehicleType || "Unknown",
      purpose: registeredVehicle.purpose || normalized.purpose || "Unknown",
      decision: normalized.decision || access.decision || "AUTHORIZED",
      status: access.status || normalized.status || "AUTHORIZED",
    } : normalized;
    setCurrentDetection((current) => !current || detectionTime(finalEvent) >= detectionTime(current) ? finalEvent : current);
    setDetections((current) => mergeDetectionRows(current, [finalEvent]));
    Promise.all([fetchCollectionFromAPI("detections"), fetchCollectionFromAPI("visits"), fetchCollectionFromAPI("alerts")]).catch(() => { });
  };
  const liveCurrent = cameraOn && liveFrame ? liveFrame : currentDetection;
  const content2 = page === "Dashboard" ? <Dashboard stats={stats} detections={detections} current={liveCurrent} visits={allVisits} cameraOn={cameraOn} toggleCamera={toggleCamera} onDetection={handleLiveDetection} onFrame={setLiveFrame} openLookup={() => setManualLookup(true)} /> : page === "Live Monitoring" ? <Live current={liveCurrent} cameraOn={cameraOn} toggleCamera={toggleCamera} onDetection={handleLiveDetection} onFrame={setLiveFrame} openLookup={() => setManualLookup(true)} /> : page === "Vehicles" ? (selectedPlate ? <Profile plate={selectedPlate} vehicles={vehicles} detections={detections} nav={nav} /> : <Vehicles vehicles={debouncedQuery ? searchVehiclesSync(debouncedQuery) : vehicles} query={query} setQuery={setQuery} nav={nav} notify={notify} select={setSelectedPlate} />) : page === "Register Vehicle" ? <Registration nav={nav} notify={notify} vehicles={vehicles} /> : page === "Vehicle Verification Center" ? <Validator vehicles={vehicles} nav={nav} /> : page === "Reports" ? <Reports vehicles={vehicles} visits={allVisits} detections={detections} /> : page === "Analytics" ? <Analytics vehicles={vehicles} visits={allVisits} detections={detections} /> : page === "Settings" ? <Diagnostics cameraOn={cameraOn} toggleCamera={toggleCamera} aiOnline={aiOnline} /> : page === "Permissions" ? <AccessManager title="Permissions" collection="permissions" createItem={createPermission} vehicles={vehicles} /> : page === "Invitations" ? <AccessManager title="Invitations" collection="invitations" createItem={createInvitation} vehicles={vehicles} /> : page === "Visit History" ? <History visits={allVisits} vehicles={vehicles} /> : page === "Alerts" ? <Alerts alerts={alerts} /> : page === "Password Requests" ? <PasswordRequests /> : page === "Complaints" ? <ComplaintsAdmin /> : <Placeholder page={page} vehicles={vehicles} detections={detections} />;
  const liveSignal = aiOnline ? (cameraOn ? "AI Processing Active" : "AI Standby") : cameraOn ? "Camera On \u00b7 AI Offline" : "System Idle";
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><LogoMark theme="admin" size={44} /></div>
          <div className="brand-copy">
            <strong>NexPlate</strong>
            <span>Intelligent Vehicle Access</span>
          </div>
        </div>
        <nav className="sidebar-nav-grouped">
          {navGroups.map((group) => (
            <div key={group.title} className="nav-group">
              <div className="nav-group-header">{group.title}</div>
              <div className="nav-group-items">
                {group.items.map((item) => {
                  const Icon = item.icon || List;
                  const isActive = page === item.id;
                  return (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      className={isActive ? "active" : ""}
                      onClick={() => nav(item.id)}
                      key={item.id}
                      title={`${item.label}${item.id === "Alerts" && unreadAlertCount ? `: ${unreadAlertCount} unread` : item.id === "Complaints" && unresolvedComplaintCount ? `: ${unresolvedComplaintCount} unresolved` : item.id === "Password Requests" && pendingResetCount ? `: ${pendingResetCount} pending` : ""}`}
                    >
                      <Icon size={15} />
                      <span className="nav-label">{item.label}</span>
                      {item.badge && <span className="nav-badge-live">{item.badge}</span>}
                      {item.id === "Alerts" && unreadAlertCount > 0 && <span className="nav-badge-count" aria-label={`${unreadAlertCount} unread security alerts`}>{unreadAlertCount > 99 ? "99+" : unreadAlertCount}</span>}
                      {item.id === "Complaints" && unresolvedComplaintCount > 0 && <span className="nav-badge-count" aria-label={`${unresolvedComplaintCount} unresolved support issues`}>{unresolvedComplaintCount > 99 ? "99+" : unresolvedComplaintCount}</span>}
                      {item.id === "Password Requests" && pendingResetCount > 0 && <span className="nav-badge-count" aria-label={`${pendingResetCount} pending password reset requests`}>{pendingResetCount > 99 ? "99+" : pendingResetCount}</span>}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="sidebar-foot"><span className="pulse" /> Admin · {currentUser.displayName}</div>
      </aside>
      <main>
        <header className="top-status-bar">
          <h1 className="status-title">{page}</h1>
          <label className="mobile-page-menu">
            <span>Menu</span>
            <select aria-label="Admin page" value={page} onChange={(event) => nav(event.target.value)}>
              {navItems.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <div className="status-bar-right">
            <span className={`status-pill ${aiOnline ? "online" : ""}`}>
              <span className="live-dot" />{liveSignal}
            </span>
            <ThemeToggle />
            <span className="admin-badge">ADMIN</span>
            <button className="signout-btn" onClick={handleLogout}>Sign out</button>
          </div>
        </header>
        <AnimatePresence mode="wait">
          <motion.div
            key={page}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: prefersReduced ? 0 : 0.22 }}
          >
            {content2}
          </motion.div>
        </AnimatePresence>
      </main>
      {manualLookup && <ManualLookup close={() => setManualLookup(false)} />}
      {toast && <div className="toast"><Activity size={16} /> {toast}</div>}
    </div>
  );
}

const INDIAN_STATES = {
  AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar",
  CG: "Chhattisgarh", CH: "Chandigarh", DD: "Daman & Diu", DL: "Delhi NCT",
  DN: "Dadra & Nagar Haveli", GA: "Goa", GJ: "Gujarat", HP: "Himachal Pradesh",
  HR: "Haryana", JH: "Jharkhand", JK: "Jammu & Kashmir", KA: "Karnataka",
  KL: "Kerala", LA: "Ladakh", LD: "Lakshadweep", MH: "Maharashtra",
  ML: "Meghalaya", MN: "Manipur", MP: "Madhya Pradesh", MZ: "Mizoram",
  NL: "Nagaland", OD: "Odisha", PB: "Punjab", PY: "Puducherry",
  RJ: "Rajasthan", SK: "Sikkim", TN: "Tamil Nadu", TR: "Tripura",
  TS: "Telangana", UK: "Uttarakhand", UP: "Uttar Pradesh", WB: "West Bengal"
};

function ThemeToggle() {
  const [theme, setTheme] = useState(getStoredTheme);
  useEffect(() => subscribeTheme(setTheme), []);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={() => setTheme(toggleTheme(theme))}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
      <span className="theme-toggle-label">{theme === "dark" ? "Light" : "Dark"}</span>
    </button>
  );
}

function LoginScreen({ onLogin }) {
  const navigate = useNavigate();
  const [role, setRole] = useState("CUSTOMER");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [forgotOpen, setForgotOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const customer = role === "CUSTOMER";

  const submit = async (event) => {
    event.preventDefault();
    if (loading) return;
    const customerEmail = username.trim().toLowerCase();
    const isCustomerEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail);
    const customerIdentifier = isCustomerEmail ? customerEmail : normalizePlate(username);
    if (customer && !isCustomerEmail && !isIndianPlateFormat(customerIdentifier)) return setError("Enter a valid Indian vehicle number or registered email address.");
    setError("");
    setLoading(true);
    try {
      const result = await apiLogin(customer ? customerIdentifier : username, password, role);
      const user = {
        id: result.user.id,
        username: customer ? (result.user.plate_number ? normalizePlate(result.user.plate_number) : customerIdentifier) : username,
        role: result.user.role,
        displayName: result.user.display_name,
        plateNumber: result.user.plate_number || null,
        vehicleId: null,
        email: result.user.email,
        source: "SUPABASE",
      };
      onLogin(user);
      navigate(user.role === "CUSTOMER" ? "/customer/dashboard" : "/dashboard", { replace: true });
      window.dispatchEvent(new CustomEvent("app-user-authenticated", { detail: user }));
    } catch (loginError) {
      const resetSession = getPasswordResetSession();
      if (customer && resetSession?.requestToken && normalizePlate(resetSession.plateNumber) === normalizePlate(username)) {
        try {
          const resetStatus = await getPasswordResetStatus(resetSession.requestToken);
          if (["PENDING", "APPROVED", "REJECTED", "EXPIRED", "COMPLETED"].includes(resetStatus.status)) {
            setError("");
            setForgotOpen(true);
            return;
          }
        } catch (statusError) {
          setError(`${loginError?.message || "Unable to sign in."} Recovery status could not be checked: ${statusError.message || "try again later."}`);
          return;
        }
      }
      setError(loginError?.message || "Unable to sign in with those details.");
    } finally {
      setLoading(false);
    }
  };

  const switchRole = (nextRole) => {
    setRole(nextRole);
    setError("");
    setForgotOpen(false);
  };

  return (
    <main className="auth-shell nex-auth-shell">
      <div className="auth-theme-switch"><ThemeToggle /></div>

      <section className="nex-auth-frame" aria-label="NexPlate sign in">
        <div className="nex-auth-story" aria-hidden="true">
          <div className="nex-auth-story-top">
            <span className="nex-auth-chip">Vehicle access</span>
            <span className="nex-auth-index">Sign in</span>
          </div>

          <div className="nex-auth-story-copy">
            <p className="nex-auth-kicker">For residents and security teams</p>
            <h1>Vehicle access,<br /><span>made clear</span></h1>
            <p>Review plate reads, permissions, and visit records in one place</p>
          </div>

          <div className="nex-auth-visual">
            <div className="nex-auth-event-card">
              <div className="nex-auth-event-head">
                <span>Example plate read</span>
              </div>
              <div className="nex-auth-event-body">
                <span className="nex-auth-car-icon"><CarFront size={18} /></span>
                <span className="nex-auth-plate-label">Plate number<strong>DEMO PLATE</strong></span>
              </div>
              <div className="nex-auth-event-foot"><span>Illustrative data</span></div>
            </div>
          </div>

          <div className="nex-auth-story-foot">
            <span>Plate read · Access check · Visit record</span>
          </div>
        </div>

        <section className="login-card-container nex-auth-card" aria-labelledby="nex-login-title">
          <div className="login-brand-header">
            <div className="login-brand-logo">
              <LogoMark theme={customer ? "customer" : "admin"} size={42} />
            </div>
            <div className="login-brand-titles">
              <strong>NexPlate</strong>
              <span>Intelligent vehicle access</span>
            </div>
          </div>

          <h2 className="nex-auth-card-title" id="nex-login-title">
            {customer ? "Customer sign in" : "Administrator sign in"}
          </h2>

          <div className="login-role-tabs" aria-label="Choose account type">
            <button
              type="button"
              className={`role-tab ${customer ? "active" : ""}`}
              aria-pressed={customer}
              onClick={() => switchRole("CUSTOMER")}
            >
              <CarFront size={16} /> Customer
            </button>
            <button
              type="button"
              className={`role-tab ${!customer ? "active" : ""}`}
              aria-pressed={!customer}
              onClick={() => switchRole("ADMIN")}
            >
              <ShieldCheck size={16} /> Security admin
            </button>
          </div>

          <p className="login-subtitle">
            {customer
              ? "Sign in with your registered vehicle number or email."
              : "Use your authorized administrator credentials to continue."}
          </p>

          <form className="login-form" onSubmit={submit}>
            <div className="login-form-group">
              <label className="login-label" htmlFor="nex-login-identity">
                {customer ? "Vehicle number or email" : "Administrator ID"}
              </label>
              <div className="login-input-wrap">
                {customer ? (
                  <CarFront size={16} className="login-input-icon" />
                ) : (
                  <ShieldCheck size={16} className="login-input-icon" />
                )}
                <input
                  id="nex-login-identity"
                  className={`login-input ${customer ? (isEmailLikeIdentity(username) ? "customer-email-identity" : "customer-plate-identity") : ""}`}
                  value={username}
                  placeholder={customer ? "Enter vehicle number or email" : "Enter administrator ID"}
                  onChange={(event) => setUsername(customer ? normalizeCustomerLoginInput(event.target.value) : event.target.value)}
                  autoComplete="username"
                  autoCapitalize={customer ? "off" : "none"}
                  spellCheck={false}
                  required
                />
              </div>
            </div>

            <div className="login-form-group">
              <div className="login-label-row">
                <label className="login-label" htmlFor="nex-login-password">Password</label>
                {customer && (
                  <button
                    type="button"
                    className="login-forgot-btn"
                    onClick={() => setForgotOpen(true)}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="login-input-wrap">
                <LockKeyhole size={16} className="login-input-icon" />
                <input
                  id="nex-login-password"
                  type={showPassword ? "text" : "password"}
                  className="login-input"
                  value={password}
                  placeholder="Enter your password"
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="login-pwd-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {error && <div className="login-error-alert" role="alert">{error}</div>}

            <button className="login-submit-btn" type="submit" disabled={loading}>
              {loading ? "Authenticating..." : "Sign in"}
            </button>
          </form>

          {forgotOpen && (
            customer ? (
              <ForgotPassword close={() => setForgotOpen(false)} />
            ) : (
              <AdminForgotPassword close={() => setForgotOpen(false)} />
            )
          )}

          <div className="nex-auth-card-foot">
            <ShieldCheck size={15} />
            <span>Credentials are checked by your configured authentication service.</span>
          </div>
        </section>
      </section>
    </main>
  );
}

const getVehicleIcon = (type = "") => {
  const t = String(type || "").toLowerCase();
  if (t.includes("bike") || t.includes("motorcycle") || t.includes("scooter")) return Bike;
  if (t.includes("truck") || t.includes("logistics") || t.includes("heavy") || t.includes("bus")) return Truck;
  return CarFront;
};

function VehicleSwitcher({ vehicles, selectedPlate, onSelect, statsByPlate }) {
  const [open, setOpen] = useState(false);
  const groupRef = useRef(null);
  useEffect(() => {
    const close = (event) => { if (groupRef.current && !groupRef.current.contains(event.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  if (!vehicles.length) return <div className="vehicle-switcher"><span className="switch-label">NO LINKED VEHICLES</span></div>;
  const allSelected = !selectedPlate;
  const current = allSelected ? null : vehicles.find((item) => item.plateNumber === selectedPlate) || vehicles[0];
  const CurrentIcon = allSelected ? CarFront : getVehicleIcon(current.vehicleType);
  const totalEvents = Object.values(statsByPlate || {}).reduce((sum, item) => sum + (item.detections || 0), 0);

  return <div className="vehicle-switcher" ref={groupRef}>
    <button className="switch-trigger" onClick={() => setOpen(!open)} aria-expanded={open}>
      <CurrentIcon size={18} />
      <span>
        <strong>{allSelected ? "All vehicles" : current.plateNumber}</strong>
        <small>{allSelected ? `${vehicles.length} linked · ${totalEvents} events` : `${current.vehicleType} · ${current.make || "—"} ${current.model || ""}`}</small>
      </span>
      <ChevronDown size={16} className={`switch-chevron ${open ? "open" : ""}`} />
    </button>
    {open && <motion.div className="switch-menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
      <p className="switch-title">VIEW · {vehicles.length + 1} OPTIONS</p>
      <button type="button" className={allSelected ? "active" : ""} onClick={() => { onSelect(""); setOpen(false); }}>
        <CarFront size={16} />
        <span><strong>All vehicles</strong><small>{vehicles.length} registered · combined activity</small></span>
        {allSelected && <CheckCircle2 size={15} />}
      </button>
      {vehicles.map((vehicle) => { const VIcon = getVehicleIcon(vehicle.vehicleType); return <button type="button" key={vehicle.id || vehicle.plateNumber} className={!allSelected && vehicle.plateNumber === current.plateNumber ? "active" : ""} onClick={() => { onSelect(vehicle.plateNumber); setOpen(false); }}><VIcon size={16} /><span><strong>{vehicle.plateNumber}</strong><small>{vehicle.vehicleType}{statsByPlate?.[vehicle.plateNumber] ? ` · ${statsByPlate[vehicle.plateNumber].detections} events` : ""}</small></span>{!allSelected && vehicle.plateNumber === current.plateNumber && <CheckCircle2 size={15} />}</button>; })}
    </motion.div>}
  </div>;
}

function CustomerComplaintsPanel({ complaints, complaint, setComplaint, saveComplaint, complaintMessage, pendingComplaints = [] }) {
  return <section className="page-panel customer-complaints"><div className="section-heading"><div><p className="eyebrow">Support</p><h2>Report a Problem</h2></div><span className="table-count">{pendingComplaints.length} active</span></div><form className="form-grid" onSubmit={saveComplaint}><label>Category<select value={complaint.category} onChange={(event) => setComplaint({ ...complaint, category: event.target.value })}><option value="GATE_ISSUE">Gate Issue</option><option value="WRONG_DETECTION">Wrong Detection</option><option value="OTHER">Other Issue</option></select></label><label className="full-width-field">Problem Details<textarea maxLength={500} value={complaint.description} onChange={(event) => setComplaint({ ...complaint, description: event.target.value })} placeholder="Describe the issue in detail..." required /></label><button type="submit" className="primary-btn full-width-field">Submit Complaint</button></form>{complaintMessage && <p className="muted-note text-emerald">{complaintMessage}</p>}{complaints.map((item) => <div className="complaint-item compact" key={item.id}><div className="complaint-head"><span className={`badge ${cls(item.status)}`}>{item.status}</span><small>{item.plate_number || item.plateNumber || "-"}</small></div><p className="complaint-body">{item.description}</p>{item.admin_response && <div className="admin-reply"><strong>Admin Response</strong><p>{item.admin_response}</p></div>}</div>)}</section>;
}

function CustomerDashboard({ account, onLogout, location, navigate }) {
  const [vehicles, setVehicles] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [visits, setVisits] = useState([]);
  const [detections, setDetections] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState("");
  const [selectedPlate, setSelectedPlate] = useState("");
  const [historyFilter, setHistoryFilter] = useState("ALL"); // "ALL" or specific plate number
  const [historyPage, setHistoryPage] = useState(1);
  const [selectedCategories, setSelectedCategories] = useState(["Guest Visit"]);
  const [customerAlerts, setCustomerAlerts] = useState([]);
  const [form, setForm] = useState({ plateNumber: "", vehicleType: "Car", person: "", purpose: "Guest Visit", customPurpose: "", duration: "60", startAt: "", endAt: "" });
  const [complaint, setComplaint] = useState({ category: "GATE_ISSUE", description: "" });
  const [message, setMessage] = useState("");
  const [complaintMessage, setComplaintMessage] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const refreshInProgress = useRef(false);
  const customerSection = customerRouteMap[location.pathname] || "Dashboard";
  const setCustomerSection = (section) => navigate(customerPathForSection[section] || "/customer/dashboard");

  const allVehiclesView = !selectedPlate;
  const vehicle = allVehiclesView ? null : vehicles.find((item) => item.plateNumber === selectedPlate) || vehicles[0];
  const currentTime = Date.now();
  const invitationIsLive = (item) => !["CANCELLED", "EXPIRED", "BLOCKED"].includes(String(item.status || "").toUpperCase())
    && (!item.startAt || currentTime >= new Date(item.startAt).getTime())
    && (!item.endAt || currentTime <= new Date(item.endAt).getTime());
  const plateIsValid = (item) => item
    && item.status !== "BLOCKED"
    && (!item.valid_from && !item.validFrom || currentTime >= new Date(item.valid_from || item.validFrom).getTime())
    && (!item.valid_until && !item.validUntil || currentTime <= new Date(item.valid_until || item.validUntil).getTime());
  const activeInvitation = invitations.find((item) => (allVehiclesView || normalizePlate(item.plateNumber) === normalizePlate(selectedPlate)) && invitationIsLive(item));
  const isVehicleValid = allVehiclesView ? vehicles.some((item) => plateIsValid(item)) : plateIsValid(vehicle);
  const access = activeInvitation
    ? { decision: "AUTHORIZED", reason: allVehiclesView ? "An invitation is live on this account" : "Invitation is valid", invitation: activeInvitation }
    : isVehicleValid
      ? { decision: "AUTHORIZED", reason: allVehiclesView ? "At least one registered vehicle holds a valid permission" : "Registered vehicle permission is valid", invitation: null }
      : { decision: "UNAUTHORIZED", reason: vehicle?.status === "BLOCKED" ? "Vehicle is blocked" : "No valid access permission", invitation: null };
  const ownedPlates = new Set(vehicles.map((item) => normalizePlate(item.plateNumber)));
  const statsByPlate = Object.fromEntries(vehicles.map((item) => {
    const plate = normalizePlate(item.plateNumber);
    const plateVisits = visits.filter((visit) => normalizePlate(visit.plateNumber || visit.plate_number) === plate);
    const plateDetections = detections.filter((detection) => normalizePlate(detection.plateNumber || detection.plate_number) === plate);
    const durations = plateVisits.map((visit) => Number(visit.durationMinutes || visit.duration_minutes || 0)).filter(Boolean);
    return [item.plateNumber, {
      detections: plateDetections.length,
      visits: plateVisits.length,
      averageStay: durations.length ? Math.round(durations.reduce((sum, duration) => sum + duration, 0) / durations.length) : 0,
    }];
  }));

  const invitedVehicles = invitations.map((invitation) => ({
    id: `invitation-${invitation.id}`,
    plateNumber: normalizePlate(invitation.plateNumber),
    vehicleType: invitation.vehicleType || "Unknown",
    ownerName: invitation.person || "Invited visitor",
    source: "INVITATION",
  }));
  const trackedVehicles = [...vehicles];
  invitedVehicles.forEach((invited) => {
    if (invited.plateNumber && !trackedVehicles.some((item) => normalizePlate(item.plateNumber) === invited.plateNumber)) trackedVehicles.push(invited);
  });
  const trackedPlates = new Set(trackedVehicles.map((item) => normalizePlate(item.plateNumber)));
  const trackedVehicleByPlate = new Map(trackedVehicles.map((item) => [normalizePlate(item.plateNumber), item]));
  const allAccountHistory = [
    ...visits.filter((item) => trackedPlates.has(normalizePlate(item.plateNumber || item.plate_number))).map((item) => ({
      ...item,
      plateNumber: item.plateNumber || item.plate_number,
      entryTime: item.entryTime || item.entry_time || item.timestamp,
      historyType: "Visit",
    })),
    ...detections.filter((item) => trackedPlates.has(normalizePlate(item.plateNumber || item.plate_number))).map((item) => ({
      ...item,
      plateNumber: item.plateNumber || item.plate_number,
      entryTime: item.timestamp || item.detected_at,
      historyType: "Detection",
    })),
  ].map((item) => ({
    ...item,
    vehicleType: trackedVehicleByPlate.get(normalizePlate(item.plateNumber))?.vehicleType || item.vehicleType || item.vehicle_type || "Unknown",
    status: resolvedHistoryStatus(item),
    registryStatus: currentRegistryStatus(item.plateNumber, vehicles, invitations),
    vehicleSource: ownedPlates.has(normalizePlate(item.plateNumber)) ? "Registered" : "Invitation",
  }));
  const uniqueAccountHistory = Array.from(new Map(allAccountHistory.map((item) => [`${item.id || item.plateNumber}-${item.historyType}-${item.entryTime}`, item])).values());
  uniqueAccountHistory.sort((left, right) => new Date(right.entryTime || right.timestamp) - new Date(left.entryTime || left.timestamp));

  const filteredHistory = historyFilter === "ALL"
    ? uniqueAccountHistory
    : uniqueAccountHistory.filter((item) => normalizePlate(item.plateNumber) === normalizePlate(historyFilter));
  const historyPageCount = Math.max(1, Math.ceil(filteredHistory.length / 25));
  const visibleHistory = filteredHistory.slice((Math.min(historyPage, historyPageCount) - 1) * 25, Math.min(historyPage, historyPageCount) * 25);

  const refresh = async (showLoading = false) => {
    if (refreshInProgress.current) return;
    refreshInProgress.current = true;
    if (showLoading) setDataLoading(true);
    setDataError("");
    try {
      const data = await fetchCustomerPortalData();
      setVehicles(data.vehicles);
      setInvitations(data.invitations);
      setVisits(data.visits);
      setDetections(data.detections);
      setCustomerAlerts(data.alerts);
      setComplaints(data.complaints);
      setSelectedPlate((current) => !current || data.vehicles.some((item) => normalizePlate(item.plateNumber) === normalizePlate(current))
        ? current
        : data.vehicles[0]?.plateNumber || "");
    } catch (error) {
      if (error.status === 401) {
        onLogout();
        return;
      }
      setDataError(error.message || "Could not load customer data from the database.");
    } finally {
      setDataLoading(false);
      refreshInProgress.current = false;
    }
  };

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30000);
    const refreshOnFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", refreshOnFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshOnFocus);
    };
  }, [account.id]);

  const updateStart = (startAt, duration = form.duration) => setForm({ ...form, startAt, endAt: startAt && Number(duration) > 0 ? toDateTimeLocal(new Date(new Date(startAt).getTime() + Number(duration) * 60000)) : form.endAt });

  const toggleCategory = (cat) => {
    let next;
    if (selectedCategories.includes(cat)) {
      next = selectedCategories.filter((c) => c !== cat);
      if (!next.length) next = ["Guest Visit"];
    } else {
      next = [...selectedCategories, cat];
    }
    setSelectedCategories(next);
    setForm((prev) => ({
      ...prev,
      purpose: next.includes("Other") ? "Other" : next[0],
    }));
  };

  const saveInvitation = async (event) => {
    event.preventDefault();
    if (!isIndianPlateFormat(form.plateNumber)) return setMessage("Enter a valid Indian visitor vehicle number.");
    if (!form.person.trim() || !form.startAt || !form.endAt || new Date(form.endAt) <= new Date(form.startAt)) return setMessage("Enter visitor name, vehicle, and a valid time range.");

    const finalPurpose = selectedCategories.includes("Other") && form.customPurpose.trim()
      ? form.customPurpose.trim()
      : selectedCategories.join(", ");

    try {
      await createInvitation({
        ...form,
        person: form.person.trim(),
        purpose: finalPurpose,
        plateNumber: normalizePlate(form.plateNumber),
        ownerPlateNumber: normalizePlate(selectedPlate || account.plateNumber),
        createdBy: account.username,
        status: "ACTIVE",
        source: "REAL"
      });
      await refresh();
      setForm({ plateNumber: "", vehicleType: "Car", person: "", purpose: "Guest Visit", customPurpose: "", duration: "60", startAt: "", endAt: "" });
      setSelectedCategories(["Guest Visit"]);
      setMessage("Guest invitation created & synchronized to AI camera gateway!");
    } catch (error) { setMessage(error.message || "Invitation could not be created."); }
  };

  const saveComplaint = async (event) => {
    event.preventDefault();
    if (!complaint.description.trim()) return setComplaintMessage("Please enter problem details.");
    try {
      await createComplaint({
        category: complaint.category,
        description: complaint.description.trim(),
        customer_id: account.id,
        plate_number: selectedPlate || account.plateNumber,
        createdBy: account.username,
        status: "OPEN"
      });
      await refresh();
      setComplaint({ category: "GATE_ISSUE", description: "" });
      setComplaintMessage("Complaint submitted to security admin successfully!");
    } catch (err) {
      setComplaintMessage(err.message || "Failed to submit complaint.");
    }
  };

  const ownerDisplayName = account.displayName || vehicle?.ownerName || account.username || "Vehicle Owner";
  const SelectedIcon = getVehicleIcon(vehicle?.vehicleType);

  const categoryOptions = [
    { id: "Guest Visit", label: "Guest" },
    { id: "Contractor", label: "Contractor" },
    { id: "Courier Delivery", label: "Courier" },
    { id: "Facility Maintenance", label: "Maintenance" },
    { id: "Resident", label: "Resident" },
    { id: "Official VIP", label: "VIP" },
    { id: "Other", label: "Others" },
  ];

  const pendingComplaints = complaints.filter((item) => ["OPEN", "IN_REVIEW"].includes(item.status));
  const visibleAlerts = customerAlerts;
  const customerReportVehicles = trackedVehicles;
  const customerReportVisits = uniqueAccountHistory.filter((item) => item.historyType === "Visit");
  const downloadCustomerBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      customer: { username: account.username, displayName: ownerDisplayName, primaryPlate: account.plateNumber },
      vehicles,
      invitations,
      visitHistory: uniqueAccountHistory,
      complaints,
      alerts: visibleAlerts,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `nexplate-customer-database-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const markCustomerAlertRead = async (alert) => {
    setAlertMessage("");
    try {
      await markAlertRead(alert.id);
      await refresh();
    } catch (error) {
      setAlertMessage(error.message || "Could not mark this alert as read.");
    }
  };
  const customerNavItems = [
    { id: "Dashboard", label: "Dashboard", Icon: BarChart3 },
    { id: "Vehicles", label: "Vehicles", Icon: CarFront },
    { id: "Invitations", label: "Invitations", Icon: Ticket },
    { id: "History", label: "Visit History", Icon: ClipboardList },
    { id: "Complaints", label: "Complaints", Icon: MessageSquareWarning },
    { id: "Alerts", label: "Alerts", Icon: CircleAlert },
    { id: "Reports", label: "Reports", Icon: FileBarChart },
    { id: "Settings", label: "Settings", Icon: Settings },
    { id: "Backup", label: "Backup", Icon: Download },
  ];

  return <div className="app-shell customer-shell">
    <main data-customer-section={customerSection}>
      <header>
        <div>
          <div className="admin-status-indicator"><span className="admin-indicator-dot" /> CUSTOMER PORTAL GATEWAY</div>
          <h1 className="welcome-greeting">Welcome, {ownerDisplayName}</h1>
        </div>
        <div className="header-meta">
          <VehicleSwitcher vehicles={vehicles} selectedPlate={selectedPlate} onSelect={setSelectedPlate} statsByPlate={statsByPlate} />
          <ThemeToggle />
          <button onClick={onLogout} className="signout-btn">Sign out</button>
        </div>
      </header>
      <div className="mode-banner">
        <span className={`live-dot ${access.decision === "AUTHORIZED" ? "authorized" : "danger"}`} /> CUSTOMER PORTAL
        <small>{vehicles.length} registered vehicle{vehicles.length === 1 ? "" : "s"} · viewing {allVehiclesView ? "all vehicles" : selectedPlate}</small>
      </div>
      <nav className="customer-portal-nav" aria-label="Customer portal navigation">
        {customerNavItems.map(({ id, label, Icon }) => <button type="button" key={id} className={customerSection === id ? "active" : ""} aria-current={customerSection === id ? "page" : undefined} onClick={() => setCustomerSection(id)}><Icon size={15} />{label}</button>)}
      </nav>
      <label className="mobile-page-menu customer-mobile-menu">
        <span>Menu</span>
        <select aria-label="Customer portal page" value={customerSection} onChange={(event) => setCustomerSection(event.target.value)}>
          {customerNavItems.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>

      {dataLoading && <section className="page-panel customer-data-state" aria-live="polite" aria-busy="true">
        <p className="eyebrow">Secure account data</p>
        <h2>Loading your database records…</h2>
        <div className="customer-skeleton-grid"><span /><span /><span /></div>
      </section>}
      {!dataLoading && dataError && <section className="page-panel customer-data-state" role="alert">
        <p className="eyebrow">Data connection</p>
        <h2>Customer data is unavailable</h2>
        <p>{dataError}</p>
        <button type="button" className="primary-btn" onClick={() => void refresh(true)}>Retry database connection</button>
      </section>}
      {!dataLoading && !dataError && <>
      {customerSection === "Dashboard" && <div className="customer-view">
        <section className="page-panel">
          <div className="section-heading">
            <div><p className="eyebrow">Customer dashboard</p><h2>{ownerDisplayName}</h2><p className="muted-sm">{allVehiclesView ? `All vehicles · ${vehicles.length} linked` : `Selected vehicle: ${vehicle?.plateNumber || selectedPlate} · ${vehicle?.vehicleType || "Vehicle"}`}</p></div>
            <span className="demo-chip">{vehicles.length} linked</span>
          </div>
          {allVehiclesView ? (
            <div className="fleet-summary">
              {vehicles.map((item) => {
                const plate = item.plateNumber;
                const plateStats = statsByPlate[plate] || {};
                const lastSeen = uniqueAccountHistory.find((row) => normalizePlate(row.plateNumber) === normalizePlate(plate))?.entryTime;
                const pass = invitations.find((entry) => normalizePlate(entry.plateNumber) === normalizePlate(plate) && invitationIsLive(entry));
                const isVip = /vip|dignitary/i.test(`${item.purpose || ""} ${pass?.purpose || ""}`);
                return <div className="fleet-row" key={item.id || plate} role="button" tabIndex={0}
                  onClick={() => setSelectedPlate(plate)}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedPlate(plate); } }}>
                  <span className="fleet-plate">{plate}<small className="muted-sm" style={{ display: "block", fontWeight: 500 }}>{item.vehicleType || "Vehicle"} · {item.make || "-"} {item.model || ""}</small></span>
                  <span className="fleet-meta">
                    <span>Purpose <b>{item.purpose || "Personal"}</b></span>
                    <span>Visitor <b>{pass?.purpose || "—"}</b></span>
                    <span>Authorizer <b>{pass?.createdBy || pass?.invitedBy || "Self"}</b></span>
                    <span>Last seen <b>{lastSeen ? new Date(lastSeen).toLocaleString() : "—"}</b></span>
                    <span>Avg stay <b>{plateStats.averageStay ? `${Math.floor(plateStats.averageStay / 60)}h ${plateStats.averageStay % 60}m` : "—"}</b></span>
                    {isVip && <span className="badge approved">VIP</span>}
                  </span>
                  <span className="fleet-figures">
                    <span><b>{plateStats.detections ?? 0}</b>events</span>
                    <span><b>{plateStats.visits ?? 0}</b>visits</span>
                    <span><b>{pass ? "ACTIVE" : "NONE"}</b>pass</span>
                  </span>
                </div>;
              })}
            </div>
          ) : (
            <div className="profile-grid">
              <Info title="Vehicle Info" values={[["Type", vehicle?.vehicleType], ["Make / Model", `${vehicle?.make || "-"} ${vehicle?.model || ""}`], ["Color", vehicle?.color || "-"], ["Purpose", vehicle?.purpose || "Personal"]]} />
              <Info title="Access Status" values={[["Decision", access.decision], ["Reason", access.reason], ["Permission", access.invitation ? "Invitation Active" : "Registered Vehicle"], ["Invited by", access.invitation?.createdBy || access.invitation?.invitedBy || "—"]]} />
              <Info title="Activity Stats" values={[["Detections", statsByPlate[selectedPlate]?.detections ?? 0], ["Visits", statsByPlate[selectedPlate]?.visits ?? 0], ["Average Stay", statsByPlate[selectedPlate]?.averageStay ? `${Math.floor(statsByPlate[selectedPlate].averageStay / 60)}h ${statsByPlate[selectedPlate].averageStay % 60}m` : "-"]]} />
            </div>
          )}
        </section>
        <section className="page-panel">
          <div className="section-heading"><div><p className="eyebrow">Latest activity</p><h2>Registered and invited vehicles</h2></div><button type="button" className="text-action" onClick={() => setCustomerSection("History")}>View full history</button></div>
          <div className="table-wrap"><table><thead><tr><th>Time</th><th>Vehicle</th><th>Plate</th><th>Source</th><th>Activity</th><th>Registry</th><th>Event status</th></tr></thead><tbody>
            {uniqueAccountHistory.slice(0, 6).map((item) => { const RowIcon = getVehicleIcon(item.vehicleType); return <tr key={`${item.id}-${item.historyType}-${item.entryTime}`}><td>{clock(item.entryTime || item.timestamp)}</td><td><span className="vehicle-type-tag"><RowIcon size={15} />{item.vehicleType}</span></td><td className="plate">{item.plateNumber}</td><td>{item.vehicleSource}</td><td>{item.historyType}</td><td><span className={`badge ${cls(item.registryStatus)}`}>{item.registryStatus}</span></td><td><span className={`badge ${cls(item.status)}`}>{item.status}</span></td></tr>; })}
          </tbody></table>{!uniqueAccountHistory.length && <div className="empty">Visit and detection activity for your registered and invited vehicles will appear here.</div>}</div>
        </section>
      </div>}

      {customerSection === "Vehicles" && <section className="page-panel customer-view">
        <div className="section-heading"><div><p className="eyebrow">Your registry</p><h2>Registered vehicles</h2></div><span className="table-count">{vehicles.length} linked</span></div>
        {vehicles.length ? <div className="profile-grid customer-vehicle-grid">{vehicles.map((item) => <Info key={item.id || item.plateNumber} title={item.plateNumber} values={[["Type", item.vehicleType], ["Make / Model", `${item.make || "-"} ${item.model || ""}`], ["Color", item.color || "-"], ["Purpose", item.purpose || "Personal"], ["Access", item.status || "Registered"], ["Visits", statsByPlate[item.plateNumber]?.visits ?? 0]]} />)}</div> : <div className="empty">No registered vehicles are linked to this customer account.</div>}
      </section>}

      {customerSection === "Invitations" && <div className="customer-view">
        <section className="page-panel">
          <div className="section-heading"><div><p className="eyebrow">Invite a guest</p><h2>Create invitation <small className="muted-sm">for {selectedPlate}</small></h2></div></div>
          <form className="form-grid" onSubmit={saveInvitation}>
            <label className="full-width-field">Visitor category / purpose<div className="checkbox-category-grid">{categoryOptions.map((cat) => { const checked = selectedCategories.includes(cat.id); return <label key={cat.id} className={`checkbox-chip ${checked ? "active" : ""}`}><input type="checkbox" checked={checked} onChange={() => toggleCategory(cat.id)} /><span className="chip-label">{cat.label}</span></label>; })}</div></label>
            {selectedCategories.includes("Other") && <label className="full-width-field">Optional type<input value={form.customPurpose} onChange={(event) => setForm({ ...form, customPurpose: event.target.value })} placeholder="Describe the purpose (optional)" /></label>}
            <label>Visitor vehicle number<input value={form.plateNumber} onChange={(event) => setForm({ ...form, plateNumber: event.target.value })} placeholder="e.g. AP28XY4567" required /></label>
            <label>Visitor name<input value={form.person} onChange={(event) => setForm({ ...form, person: event.target.value })} placeholder="Full visitor name" required /></label>
            <Select name="vehicleType" value={form.vehicleType} onChange={(event) => setForm({ ...form, vehicleType: event.target.value })} values={typesForForm} label="Visitor vehicle type" />
            <Select name="duration" value={form.duration} onChange={(event) => { const duration = event.target.value; setForm({ ...form, duration, endAt: form.startAt && Number(duration) > 0 ? toDateTimeLocal(new Date(new Date(form.startAt).getTime() + Number(duration) * 60000)) : "" }); }} values={durationOptions.map(([value, label]) => `${value}|${label}`)} label="Visit duration" />
            <label>Start time<input type="datetime-local" value={form.startAt} onChange={(event) => updateStart(event.target.value)} required /></label>
            <label>End time<input type="datetime-local" value={form.endAt} onChange={(event) => setForm({ ...form, endAt: event.target.value })} required /></label>
            <button type="submit" className="primary-btn full-width-field">Generate & sync invitation</button>
          </form>{message && <p className="muted-note text-emerald">{message}</p>}
        </section>
        <section className="page-panel"><div className="section-heading"><div><p className="eyebrow">Guest passes</p><h2>My invitations</h2></div><span className="table-count">{invitations.length} total</span></div>
          <div className="table-wrap"><table><thead><tr><th>Visitor vehicle</th><th>Visitor</th><th>Purpose</th><th>Start</th><th>End</th><th>Status</th></tr></thead><tbody>
            {invitations.map((item) => { const now = Date.now(); const active = !["CANCELLED", "EXPIRED", "BLOCKED"].includes(String(item.status || "").toUpperCase()) && (!item.startAt || now >= new Date(item.startAt).getTime()) && (!item.endAt || now <= new Date(item.endAt).getTime()); return <tr key={item.id}><td className="plate">{item.plateNumber}</td><td>{item.person || "-"}</td><td>{item.purpose || "-"}</td><td>{item.startAt ? new Date(item.startAt).toLocaleString() : "-"}</td><td>{item.endAt ? new Date(item.endAt).toLocaleString() : "-"}</td><td><span className={`badge ${cls(active ? "TEMPORARY" : "EXPIRED")}`}>{active ? "ACTIVE" : "EXPIRED"}</span></td></tr>; })}
          </tbody></table>{!invitations.length && <div className="empty">No guest invitations yet.</div>}</div>
        </section>
      </div>}

      {customerSection === "History" && <section className="page-panel customer-view">
        <div className="section-heading"><div><p className="eyebrow">Entry and exit records</p><h2>Visit history</h2></div><span className="table-count">{filteredHistory.length} records</span></div>
        <div className="history-filter-pills"><button className={`filter-pill ${historyFilter === "ALL" ? "active" : ""}`} onClick={() => { setHistoryFilter("ALL"); setHistoryPage(1); }}>All vehicles ({uniqueAccountHistory.length})</button>{trackedVehicles.map((item) => { const VIcon = getVehicleIcon(item.vehicleType); return <button key={item.id || item.plateNumber} className={`filter-pill ${historyFilter === item.plateNumber ? "active" : ""}`} onClick={() => { setHistoryFilter(item.plateNumber); setHistoryPage(1); }}><VIcon size={14} />{item.plateNumber}</button>; })}</div>
        <div className="table-wrap"><table><thead><tr><th>Time</th><th>Vehicle type</th><th>Plate</th><th>Source</th><th>Activity</th><th>Registry</th><th>Event status</th></tr></thead><tbody>
          {visibleHistory.map((item) => { const RowIcon = getVehicleIcon(item.vehicleType); return <tr key={`${item.id}-${item.historyType}-${item.entryTime}`}><td>{clock(item.entryTime || item.timestamp)}</td><td><span className="vehicle-type-tag"><RowIcon size={15} />{item.vehicleType}</span></td><td className="plate">{item.plateNumber}</td><td>{item.vehicleSource}</td><td>{item.historyType}</td><td><span className={`badge ${cls(item.registryStatus)}`}>{item.registryStatus}</span></td><td><span className={`badge ${cls(item.status)}`}>{item.status}</span></td></tr>; })}
        </tbody></table>{!filteredHistory.length && <div className="empty">No records found for this selection.</div>}</div>
        {historyPageCount > 1 && <div className="pagination-controls" aria-label="Visit history pages"><span>Page {Math.min(historyPage, historyPageCount)} of {historyPageCount}</span><button type="button" disabled={historyPage <= 1} onClick={() => setHistoryPage((current) => Math.max(1, current - 1))}>Previous</button><button type="button" disabled={historyPage >= historyPageCount} onClick={() => setHistoryPage((current) => Math.min(historyPageCount, current + 1))}>Next</button></div>}
      </section>}

      {customerSection === "Complaints" && <CustomerComplaintsPanel complaints={complaints} complaint={complaint} setComplaint={setComplaint} saveComplaint={saveComplaint} complaintMessage={complaintMessage} pendingComplaints={pendingComplaints} />}

      {customerSection === "Alerts" && <section className="page-panel customer-view"><div className="section-heading"><div><p className="eyebrow">Account activity</p><h2>Alerts</h2></div><span className="table-count">{visibleAlerts.filter((item) => !item.read).length} unread</span></div>{alertMessage && <p className="muted-note" role="alert">{alertMessage}</p>}{visibleAlerts.length ? <div className="complaint-list">{visibleAlerts.map((item) => <article className="complaint-item compact" key={item.id}><div className="complaint-head"><span className={`badge ${cls(item.status || item.type || "NOTICE")}`}>{item.status || item.type || "NOTICE"}</span><small>{item.plateNumber || item.plate_number || "Account"}</small><small>{item.timestamp || item.created_at ? new Date(item.timestamp || item.created_at).toLocaleString() : ""}</small></div><p className="complaint-body">{item.message || item.description || item.title || "Account alert"}</p>{!item.read && <button type="button" onClick={() => markCustomerAlertRead(item)}>Mark as read</button>}</article>)}</div> : <div className="empty">No alerts for your linked vehicles or invitations.</div>}</section>}

      {customerSection === "Reports" && <div className="customer-view"><Reports vehicles={customerReportVehicles} visits={customerReportVisits} /></div>}

      {customerSection === "Settings" && <section className="page-panel customer-view"><div className="section-heading"><div><p className="eyebrow">Account preferences</p><h2>Settings</h2></div></div><div className="profile-grid"><Info title="Customer account" values={[["Username", account.username], ["Display name", ownerDisplayName], ["Primary vehicle", account.plateNumber || "-"], ["Email", account.email || "-"]]} /><Info title="Portal overview" values={[["Registered vehicles", vehicles.length], ["Invitations", invitations.length], ["Open complaints", pendingComplaints.length], ["Unread alerts", visibleAlerts.filter((item) => !item.read).length]]} /></div></section>}

      {customerSection === "Backup" && <section className="page-panel customer-view"><div className="section-heading"><div><p className="eyebrow">Your data</p><h2>Backup</h2></div><button type="button" className="primary-btn" onClick={downloadCustomerBackup}><Download size={15} /> Download backup</button></div><p className="muted-sm">Download a JSON copy of your account profile and database records for linked vehicles, guest invitations, visit history, complaints, and alerts.</p><div className="profile-grid"><Info title="Included" values={[["Vehicles", vehicles.length], ["Invitations", invitations.length], ["History records", uniqueAccountHistory.length], ["Complaints", complaints.length], ["Alerts", visibleAlerts.length]]} /></div></section>}
      </>}
    </main>
  </div>;
}

function ForgotPassword({ close }) {
  const savedReset = getPasswordResetSession();
  const [form, setForm] = useState({ plateNumber: "", ownerName: "" });
  const [error, setError] = useState("");
  const [requestToken, setRequestToken] = useState(savedReset?.requestToken || "");
  const [requestTokenExpiresAt, setRequestTokenExpiresAt] = useState(savedReset?.requestTokenExpiresAt || "");
  const [requestStatus, setRequestStatus] = useState(savedReset?.requestToken ? "PENDING" : "NONE");
  const [rejectionReason, setRejectionReason] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [statusError, setStatusError] = useState("");
  const prefersReduced = useReducedMotion();
  useEffect(() => {
    if (!requestToken) return undefined;
    let active = true;
    let checking = false;
    let timer;
    let stopPolling = false;
    const pollStatus = async () => {
      if (!active || checking || stopPolling) return;
      checking = true;
      try {
        const status = await getPasswordResetStatus(requestToken);
        if (!active) return;
        const locallyExpired = requestTokenExpiresAt && new Date(requestTokenExpiresAt).getTime() <= Date.now();
        const effectiveStatus = status.status === "PENDING" && locallyExpired ? "EXPIRED" : status.status;
        setRequestStatus(effectiveStatus);
        setRejectionReason(status.rejectionReason || "");
        setStatusError("");
        if (status.requestTokenExpiresAt) {
          setRequestTokenExpiresAt(status.requestTokenExpiresAt);
          const currentSession = getPasswordResetSession();
          if (currentSession?.requestToken === requestToken) {
            savePasswordResetSession({ ...currentSession, requestTokenExpiresAt: status.requestTokenExpiresAt });
          }
        }
        if (["APPROVED", "REJECTED", "COMPLETED", "EXPIRED"].includes(effectiveStatus)) {
          stopPolling = true;
          window.clearInterval(timer);
        }
      } catch (statusCheckError) {
        if (active) setStatusError(statusCheckError.message || "Recovery status could not be checked.");
      } finally {
        checking = false;
      }
    };
    void pollStatus();
    timer = window.setInterval(() => void pollStatus(), 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [requestToken, requestTokenExpiresAt]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!form.ownerName.trim()) return setError("Enter the owner name exactly as registered.");
    const plateNumber = normalizePlate(form.plateNumber);
    if (!isIndianPlateFormat(plateNumber)) return setError("Enter a valid Indian vehicle number.");
    try {
      const request = await requestPasswordReset({ ...form, plateNumber });
      const resetSession = {
        requestToken: request.requestToken,
        requestTokenExpiresAt: request.requestTokenExpiresAt,
        plateNumber,
      };
      savePasswordResetSession(resetSession);
      setRequestToken(resetSession.requestToken);
      setRequestTokenExpiresAt(resetSession.requestTokenExpiresAt);
      setRequestStatus("PENDING");
      setRejectionReason("");
    } catch (err) {
      setError(err.message || "Request failed. Is the backend running?");
    }
  };
  const submitNewPassword = async (event) => {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) return setError("The new password and confirmation do not match.");
    setPasswordSaving(true);
    try {
      await completePasswordReset(requestToken, newPassword, confirmPassword);
      savePasswordResetSession(null);
      setRequestToken("");
      setRequestStatus("COMPLETED");
      setNewPassword("");
      setConfirmPassword("");
    } catch (passwordError) {
      setError(passwordError.message || "The new password could not be saved.");
    } finally {
      setPasswordSaving(false);
    }
  };
  return createPortal(
    <div className="lookup-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <motion.section
        className="lookup-modal forgot-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-recovery-title"
        initial={prefersReduced ? false : { opacity: 0, y: 22, scale: 0.98 }}
        animate={prefersReduced ? {} : { opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 340, damping: 26 }}
      >
        <div className="section-heading">
          <div><p className="eyebrow">Account recovery</p><h2 id="customer-recovery-title">Request a password reset</h2></div>
          <button type="button" className="icon-button" aria-label="Close account recovery" onClick={close}><X size={18} /></button>
        </div>
        {requestStatus === "NONE" ? (
          <form className="form-grid" onSubmit={submit}>
            <label>Vehicle number<input value={form.plateNumber} onChange={(event) => setForm((current) => ({ ...current, plateNumber: normalizePlate(event.target.value) }))} placeholder="AP12A1234" autoCapitalize="characters" autoComplete="off" spellCheck={false} inputMode="text" maxLength={10} required /></label>
            <label>Owner name<input value={form.ownerName} onChange={(event) => setForm((current) => ({ ...current, ownerName: event.target.value }))} placeholder="As registered on the vehicle" autoComplete="name" required /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" type="submit"><KeyRound size={15} /> Submit for approval</button>
            <p className="muted-sm">An admin checks the registered plate and owner before approving a password change.</p>
          </form>
        ) : requestStatus === "APPROVED" ? (
          <form className="form-grid" onSubmit={submitNewPassword}>
            <p className="muted-note" role="status">Your request was approved. Set a new password below; it will be stored securely by Supabase Auth.</p>
            <label>New password<input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
            <label>Confirm new password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" type="submit" disabled={passwordSaving}>{passwordSaving ? "Saving password..." : "Set new password"}</button>
          </form>
        ) : requestStatus === "REJECTED" ? (
          <div className="reset-confirm">
            <XCircle size={30} />
            <h3>Request declined</h3>
            <p>{rejectionReason || "The administrator declined this request."}</p>
            <button type="button" onClick={() => { savePasswordResetSession(null); setRequestToken(""); setRequestStatus("NONE"); setForm({ plateNumber: "", ownerName: "" }); }}>Done</button>
          </div>
        ) : requestStatus === "COMPLETED" ? (
          <div className="reset-confirm">
            <CheckCircle2 size={30} />
            <h3>Password updated</h3>
            <p>Your password was changed in Supabase Auth. Return to the sign-in form and log in with your new password.</p>
            <button type="button" onClick={close}>Done</button>
          </div>
        ) : requestStatus === "EXPIRED" ? (
          <div className="reset-confirm">
            <XCircle size={30} />
            <h3>Request expired</h3>
            <p>Submit a new request to ask an admin to review your password change.</p>
            <button type="button" onClick={() => { savePasswordResetSession(null); setRequestToken(""); setRequestStatus("NONE"); }}>Request again</button>
          </div>
        ) : (
          <div className="reset-confirm">
            <CheckCircle2 size={30} />
            <h3>Request received</h3>
            <p>If the vehicle number and owner name match a linked customer account, an admin will review the request. After approval, password fields will appear here in this browser.</p>
            {statusError && <p className="auth-error" role="alert">{statusError}</p>}
            <p className="muted-sm">This page checks for an update automatically. Your password is never shown to the admin or saved in the application database.</p>
            <button type="button" onClick={close}>Done</button>
          </div>
        )}
      </motion.section>
    </div>,
    document.body,
  );
}

function AdminForgotPassword({ close }) {
  const [form, setForm] = useState({ adminId: "", displayName: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const prefersReduced = useReducedMotion();
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try { await resetAdminPassword(form); setDone(true); } catch (err) { setError(err.message || "The password-reset request could not be sent."); }
  };
  return createPortal(
    <div className="lookup-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <motion.section
        className="lookup-modal forgot-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-recovery-title"
        initial={prefersReduced ? false : { opacity: 0, y: 22, scale: 0.98 }}
        animate={prefersReduced ? {} : { opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 340, damping: 26 }}
      >
        <div className="section-heading">
          <div><p className="eyebrow">Admin recovery</p><h2 id="admin-recovery-title">Request a secure reset</h2></div>
          <button type="button" className="icon-button" aria-label="Close admin recovery" onClick={close}><X size={18} /></button>
        </div>
        {done ? (
          <div className="reset-confirm">
            <CheckCircle2 size={30} />
            <h3>Check your email</h3>
            <p>If the account details match, a password-reset link was sent to the registered email address.</p>
            <button type="button" onClick={close}>Done</button>
          </div>
        ) : (
          <form className="form-grid" onSubmit={submit}>
            <label>Admin ID or email<input value={form.adminId} onChange={(event) => setForm({ ...form, adminId: event.target.value })} placeholder="admin@nexplate.internal" required /></label>
            <label>Registered name<input value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} placeholder="Your admin display name" required /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" type="submit"><KeyRound size={15} /> Send secure reset link</button>
            <p className="muted-sm">For your security, passwords are changed only through the verified email link.</p>
          </form>
        )}
      </motion.section>
    </div>,
    document.body,
  );
}
function PasswordRequests() {
  const [requests, setRequests] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [rejectingId, setRejectingId] = useState("");
  const [rejectDrafts, setRejectDrafts] = useState({});
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setRequests(await getPasswordResetRequests());
    } catch (loadError) {
      setError(loadError.message || "Password reset requests could not be loaded.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);
  const resolve = async (id, action) => {
    setMessage("");
    try {
      const adminResponse = action === "REJECTED" ? String(rejectDrafts[id] || "").trim() : "";
      if (action === "REJECTED" && !adminResponse) {
        setMessage("Enter a reason before rejecting this request.");
        return;
      }
      const result = await resolvePasswordReset(id, action, adminResponse);
      setMessage(action === "APPROVED"
        ? "Request approved; the customer can now set a new password in their recovery page."
        : result.responseDelivery === "IN_APP"
          ? "Request rejected; the reason is available to the customer in their recovery page."
          : "Request rejected, but this older request has no browser recovery token. Ask the customer to submit a new request to receive the reason.");
      setRejectingId("");
      setRejectDrafts((current) => ({ ...current, [id]: "" }));
      await load();
    } catch (resolveError) {
      setMessage(resolveError.message || "The password reset request could not be updated.");
    }
  };
  return (
    <section className="page-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Approval queue</p>
          <h2>Password reset requests <span className="demo-chip">{loading ? "LOADING" : `${requests.filter((item) => item.status === "PENDING").length} PENDING`}</span></h2>
        </div>
        {!loading && <button type="button" className="secondary-btn" onClick={() => void load()}>Refresh</button>}
      </div>
      {message && <p className="muted-note" role="status">{message}</p>}
      {error && <p className="muted-note" role="alert">{error} <button type="button" className="secondary-btn" onClick={() => void load()}>Retry</button></p>}
      {loading && <p className="muted-note" role="status">Loading password reset requests...</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Vehicle</th><th>Owner</th><th>Requested</th><th>Status / reply</th><th>Actions</th></tr></thead>
          <tbody>
            {loading
              ? Array.from({ length: 3 }, (_, index) => <tr key={`loading-${index}`} aria-hidden="true"><td colSpan={5}><span className="skeleton-row table-skeleton-bar" /></td></tr>)
              : requests.map((item) => (
                <tr key={item.id}>
                  <td className="plate">{item.plate_number}</td>
                  <td>{item.owner_name}</td>
                  <td>{new Date(item.created_at).toLocaleString()}</td>
                  <td>
                    <span className={`badge ${cls(item.status)}`}>{item.status}</span>
                    {item.admin_response && <p className="muted-sm">{item.admin_response}</p>}
                    {item.status === "PENDING" && item.has_in_app_token === false && <p className="muted-sm">This older request has no in-browser recovery token. Ask the customer to submit a new request in the browser they will use to set the password.</p>}
                    {item.status === "APPROVED" && !item.completed_at && <p className="muted-sm">Waiting for customer to set a new password.</p>}
                    {item.completed_at && <p className="muted-sm">Password updated {new Date(item.completed_at).toLocaleString()}</p>}
                  </td>
                  <td className="table-actions">
                    {item.status === "PENDING" ? <>
                      <button type="button" disabled={item.has_in_app_token === false} onClick={() => resolve(item.id, "APPROVED")}><CheckCircle2 size={13} /> Approve</button>
                      {rejectingId === item.id ? (
                        <div className="complaint-reply-box">
                          <label>Reason shown to customer<textarea
                            value={rejectDrafts[item.id] || ""}
                            onChange={(event) => setRejectDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                            maxLength={1000}
                            required
                            placeholder="Explain why this reset request is being rejected."
                          /></label>
                          <button type="button" className="danger" disabled={!String(rejectDrafts[item.id] || "").trim()} onClick={() => resolve(item.id, "REJECTED")}>Send reason and reject</button>
                          <button type="button" className="secondary-btn" onClick={() => setRejectingId("")}>Cancel</button>
                        </div>
                      ) : <button type="button" className="danger" onClick={() => setRejectingId(item.id)}><XCircle size={13} /> Reject</button>}
                    </> : <span className="muted-sm">Resolved</span>}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {!loading && !error && !requests.length && <div className="empty">No password reset requests yet.</div>}
      </div>
    </section>
  );
}

function ComplaintsAdmin() {
  const [complaints, setComplaints] = useState([]);
  const [message, setMessage] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyOpen, setReplyOpen] = useState({});
  const load = () => getComplaints().then(setComplaints).catch(() => { });
  useEffect(() => { load(); }, []);
  const update = async (id, status) => {
    setMessage("");
    const replyText = (replyDrafts[id] || "").trim();
    try {
      await updateComplaintStatus(id, status, replyText);
      setReplyDrafts((current) => ({ ...current, [id]: "" }));
      setMessage(status === "REJECTED" ? (replyText ? "Complaint rejected and reply sent to the customer." : "Complaint rejected.") : "Complaint updated.");
      load();
    } catch (error) { setMessage(error.message || "Update failed"); }
  };
  const openCount = complaints.filter((item) => String(item.status || "").toUpperCase() === "OPEN").length;
  const inReviewCount = complaints.filter((item) => String(item.status || "").toUpperCase() === "IN_REVIEW").length;
  return (
    <section className="page-panel">
      <div className="section-heading">
        <div><p className="eyebrow">Support inbox</p><h2>Customer complaints</h2></div>
        <div className="support-status-counts">
          <span className="badge open">{openCount} OPEN</span>
          <span className="badge pending">{inReviewCount} IN REVIEW</span>
        </div>
      </div>
      {message && <p className="muted-note">{message}</p>}
      <div className="complaint-list">
        {complaints.map((item) => {
          const location = getRecordLocation(item);
          return (
            <div className="complaint-item" key={item.id}>
              <div className="complaint-head">
                <span className={`badge ${cls(item.category)}`}>{item.category.replace("_", " ")}</span>
                <span className={`badge ${cls(item.status)}`}>{item.status}</span>
                <small>{new Date(item.created_at).toLocaleString()}</small>
              </div>
              <p className="complaint-body">{item.description}</p>
              {location && <small className="muted-sm">{location.label}: {upper(location.value)} · Support &amp; Issues</small>}
              {item.admin_response && <div className="admin-reply"><strong>Reply sent</strong><p>{item.admin_response}</p></div>}
              {replyOpen[item.id] && (
                <div className="complaint-reply-box">
                  <label>Reply to customer<textarea value={replyDrafts[item.id] ?? ""} onChange={(event) => setReplyDrafts((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Explain why this complaint is being rejected..." autoFocus /></label>
                  <small className="muted-sm">This reply is sent when you reject the complaint.</small>
                </div>
              )}
              <div className="complaint-meta">
                <span className="plate">{item.plate_number || "-"}</span>
                <div className="table-actions">
                  {["OPEN", "IN_REVIEW", "RESOLVED", "REJECTED"].map((status) => (
                    <button key={status} className={item.status === status ? "active" : ""} disabled={item.status === status} onClick={() => status === "REJECTED" && !replyOpen[item.id] ? setReplyOpen((current) => ({ ...current, [item.id]: true })) : update(item.id, status)}>
                      {status === "REJECTED" && !replyOpen[item.id] ? "Reject with reply" : status.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {!complaints.length && <div className="empty">No complaints yet.</div>}
    </section>
  );
}

const typesForForm = ["Sedan", "Hatchback", "Motorcycle", "Electric Scooter", "SUV", "Van", "Heavy Commercial", "Logistics Carrier", "Bus", "Multi-Utility Vehicle", "Emergency Vehicle", "Other"];
const durationOptions = [[15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], [240, "4 hours"], [480, "8 hours"], [1440, "1 day"], [2880, "2 days"], [5760, "4 days"], [10080, "1 week"], [0, "Custom"]];
const toDateTimeLocal = (date) => { const offset = date.getTimezoneOffset() * 60000; return new Date(date.getTime() - offset).toISOString().slice(0, 16); };

function Actions({ openLookup }) { return <section className="action-row"><div><p className="eyebrow">Vehicle controls</p><strong>Live camera and manual registry lookup</strong></div><div className="actions"><button onClick={openLookup}><Search size={15} /> Search plate</button></div></section>; }

function VehicleAutocomplete({ vehicles, value, onChange, onSelect, onExactMismatch, placeholder, className = "" }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [suggestions, setSuggestions] = useState([]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const term = String(value || "").trim().toLowerCase();
      setSuggestions(term.length < 2 ? [] : vehicles.filter((vehicle) => [vehicle.plateNumber, vehicle.ownerName].some((field) => String(field || "").toLowerCase().includes(term))).slice(0, 6));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [value, vehicles]);
  const choose = (vehicle) => { onSelect(vehicle); setOpen(false); setActive(-1); };
  const keyDown = (event) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive((index) => Math.min(index + 1, suggestions.length - 1)); }
    if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => Math.max(index - 1, 0)); }
    if (event.key === "Enter") { event.preventDefault(); if (active >= 0 && suggestions[active]) choose(suggestions[active]); else { const exact = vehicles.find((vehicle) => normalizePlate(vehicle.plateNumber) === normalizePlate(value)); if (exact) choose(exact); else onExactMismatch?.(value); } }
    if (event.key === "Escape") setOpen(false);
  };
  return <div className={`autocomplete ${className}`}><input value={value} placeholder={placeholder} onChange={(event) => { onChange(event.target.value); setOpen(true); }} onFocus={() => suggestions.length && setOpen(true)} onKeyDown={keyDown} />{open && suggestions.length > 0 && <div className="suggestion-menu">{suggestions.map((vehicle, index) => <button type="button" className={index === active ? "highlighted" : ""} key={vehicle.id} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(vehicle)}><strong className="plate">{vehicle.plateNumber}</strong><small>{vehicle.ownerName || "Unknown owner"}</small></button>)}</div>}</div>;
}

function ManualLookup({ close }) {
  const [plate, setPlate] = useState("");
  const [result, setResult] = useState(null);
  const [exactError, setExactError] = useState("");
  const [loading, setLoading] = useState(false);
  const backdropRef = useRef(null);
  const prefersReduced = useReducedMotion();
  const search = async (event) => {
    event.preventDefault();
    const normalized = normalizePlate(plate);
    if (!normalized) return;

    setLoading(true);
    setExactError("");
    setResult(null);

    const fallbackResult = () => {
      const localVehicle = getVehiclesSync().find((item) => normalizePlate(item.plateNumber) === normalized);
      const localInvitations = getCollection("invitations").filter((inv) => normalizePlate(inv.plateNumber) === normalized);
      const localVisits = getCollection("visits").filter((visit) => normalizePlate(visit.plateNumber) === normalized);
      const localDetections = getVehicleDetections(normalized);
      const localResult = localVehicle ? {
        ...localVehicle,
        plateNumber: localVehicle.plateNumber || normalized,
        ownerName: localVehicle.ownerName || "Unknown owner",
        category: "LOCAL CACHE",
        status: localVehicle.status || "AUTHORIZED",
        visits: localVisits,
        detections: localDetections,
        invitations: localInvitations,
        allInvitations: localInvitations,
        activeInvitation: localInvitations.find((inv) => inv.status === "ACTIVE" && new Date(inv.endAt) > new Date()) || null,
      } : {
        plateNumber: normalized,
        category: "LOCAL CACHE",
        status: "UNREGISTERED",
        visits: localVisits,
        detections: localDetections,
        invitations: localInvitations,
        allInvitations: localInvitations,
        activeInvitation: null,
      };
      return localResult;
    };

    try {
      if (!getAccessToken()) {
        setResult(fallbackResult());
        return;
      }

      const response = await fetch(`${apiUrl}/api/vehicles/${normalized}`, {
        headers: { Authorization: `Bearer ${getAccessToken() || ""}` },
      });

      if (!response.ok) {
        throw new Error(`Lookup failed (${response.status})`);
      }

      const payload = await response.json();
      const vehicle = payload && payload.category !== "NEW VEHICLE" ? payload : null;
      const invitations = vehicle ? getCollection("invitations").filter((inv) => normalizePlate(inv.plateNumber) === normalized) : [];
      const visits = vehicle ? getCollection("visits").filter((visit) => normalizePlate(visit.plateNumber) === normalized) : [];
      const detections = vehicle ? getVehicleDetections(normalized) : [];

      setResult({
        ...payload,
        vehicle,
        plateNumber: vehicle?.plateNumber || normalized,
        ownerName: vehicle?.ownerName || payload?.ownerName || "Unknown owner",
        visits,
        detections,
        invitations,
        allInvitations: invitations,
        activeInvitation: invitations.find((inv) => inv.status === "ACTIVE" && new Date(inv.endAt) > new Date()) || null,
        category: payload?.category || (vehicle ? "REGISTERED" : "LOCAL FALLBACK"),
        status: payload?.status || (vehicle ? "AUTHORIZED" : "UNREGISTERED"),
      });
    } catch {
      setResult(fallbackResult());
    } finally {
      setLoading(false);
    }
  };
  return createPortal(
    <div className="lookup-backdrop" ref={backdropRef} onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <motion.section
        className="lookup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vehicle-lookup-title"
        initial={prefersReduced ? false : { opacity: 0, y: 22, scale: 0.98 }}
        animate={prefersReduced ? {} : { opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 340, damping: 26 }}
        drag={!prefersReduced}
        dragConstraints={backdropRef}
        dragElastic={0.1}
        dragMomentum={false}
        dragTransition={{ bounceStiffness: 320, bounceDamping: 24 }}
      >
        <div className="section-heading">
          <div><p className="eyebrow">Manual fallback</p><h2 id="vehicle-lookup-title">Identify vehicle</h2></div>
          <button type="button" className="icon-button" aria-label="Close vehicle lookup" onClick={close}><X size={18} /></button>
        </div>
        <form className="lookup-form" onSubmit={search}>
          <input autoFocus value={plate} onChange={(event) => setPlate(event.target.value)} placeholder="ENTER PLATE NUMBER" />
          <button type="submit"><Search size={15} /> {loading ? "Searching" : "Identify"}</button>
        </form>
        {result && <div className={`lookup-result ${String(result.status).toLowerCase()}`}><strong>{result.category || result.status}</strong><div className="lookup-grid">{["id", "plateNumber", "vehicleType", "make", "model", "color", "ownerName", "ownerPhone", "driverName", "driverPhone", "purpose", "accessType", "status"].map((field) => <div key={field}><span>{field}</span><b>{upper(result[field])}</b></div>)}</div></div>}
      </motion.section>
    </div>,
    document.body,
  );
}

function Camera({ cameraOn, toggleCamera, onDetection, onFrame }) {
  const videoRef = useRef(null);
  const [error, setError] = useState("");
  const [engine, setEngine] = useState("idle");
  const healthRef = useRef("idle");
  const frameFailuresRef = useRef(0);
  const [cameras, setCameras] = useState([]);
  const [selectedCamera, setSelectedCamera] = useState("");
  const [fps, setFps] = useState(0);
  const [resolution, setResolution] = useState("");
  const [cameraState, setCameraState] = useState("OFF");
  const [frameResult, setFrameResult] = useState(null);
  const [startupTimings, setStartupTimings] = useState(null);
  const cameraId = selectedCamera || "laptop-browser-1";
  const [attempt, setAttempt] = useState(0);

  const startStream = (cameraOn && !error);
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return undefined;
    let cancelled = false;
    navigator.mediaDevices.enumerateDevices().then((devices) => {
      if (cancelled) return;
      const list = devices.filter((device) => device.kind === "videoinput").map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Camera ${index + 1}` }));
      setCameras(list);
      if (list.length && !selectedCamera) setSelectedCamera(list[0].deviceId);
    }).catch(() => { });
    const onChange = () => {
      navigator.mediaDevices.enumerateDevices().then((devices) => {
        const list = devices.filter((device) => device.kind === "videoinput").map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Camera ${index + 1}` }));
        setCameras(list);
        if (list.length && !list.some((device) => device.deviceId === selectedCamera)) setSelectedCamera(list[0].deviceId);
      }).catch(() => { });
    };
    navigator.mediaDevices.addEventListener?.("devicechange", onChange);
    return () => { cancelled = true; navigator.mediaDevices.removeEventListener?.("devicechange", onChange); };
  }, []);

  useEffect(() => {
    let stream;
    let cancelled = false;
    if (!cameraOn) {
      if (videoRef.current) videoRef.current.srcObject = null;
      setError("");
      setEngine("idle");
      setCameraState("OFF");
      setFps(0);
      setFrameResult(null);
      return undefined;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is unavailable in this browser");
      setCameraState("UNSUPPORTED");
      return undefined;
    }
    const requestedVideo = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
    const constraints = { video: selectedCamera ? { ...requestedVideo, deviceId: { exact: selectedCamera } } : { ...requestedVideo, facingMode: "user" }, audio: false };
    setCameraState("REQUESTING");
    setError("");
    navigator.mediaDevices.getUserMedia(constraints).then((value) => {
      if (cancelled) {
        value.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = value;
      setCameraState("CONNECTED");
      if (videoRef.current) videoRef.current.srcObject = value;
    }).catch((err) => {
      setError(err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") ? "CAMERA PERMISSION DENIED - allow camera access and restart" : "CAMERA OFFLINE - no camera is available");
      setCameraState(err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") ? "PERMISSION_DENIED" : "OFFLINE");
    });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      if (stream && videoRef.current?.srcObject === stream) videoRef.current.srcObject = null;
    };
  }, [cameraOn, selectedCamera, attempt]);
  useEffect(() => {
    if (!cameraOn) return undefined;
    let stopped = false;
    let timer = 0;
    const probe = async () => {
      try {
        const controller = new AbortController();
        // The first call through a preview tunnel can take over 3 s while the
        // connection is established, so do not abort early and report offline.
        const timeout = window.setTimeout(() => controller.abort(), 8000);
        const response = await fetch(`${aiUrl}/health`, { signal: controller.signal });
        window.clearTimeout(timeout);
        const health = await response.json().catch(() => ({}));
        if (!stopped) {
          const next = response.ok ? (health.status === "degraded" ? "degraded" : "online") : "offline";
          healthRef.current = next;
          frameFailuresRef.current = 0;
          setEngine(next);
          setStartupTimings(health.startup_timings || null);
        }
      } catch {
        if (!stopped) {
          healthRef.current = "offline";
          frameFailuresRef.current += 1;
          if (frameFailuresRef.current >= 2) setEngine("offline");
        }
      }
      if (!stopped) timer = window.setTimeout(probe, 5000);
    };
    probe();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [cameraOn]);
  useEffect(() => {
    if (!cameraOn || error) return undefined;
    const canvas = document.createElement("canvas");
    let busy = false;
    let stopped = false;
    let timer = 0;
    const frameIntervalMs = 1000;
    let lastFrameAt = 0;
    const feedFps = () => {
      const now = Date.now();
      if (lastFrameAt) setFps(Math.round(1000 / Math.max(now - lastFrameAt, 1)));
      lastFrameAt = now;
    };
    const scheduleNextFrame = (delay = frameIntervalMs) => {
      if (!stopped) timer = window.setTimeout(processFrame, delay);
    };
    const processFrame = async () => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || busy) {
        scheduleNextFrame();
        return;
      }
      const frameStarted = performance.now();
      if (video.videoWidth) setResolution(`${video.videoWidth} x ${video.videoHeight}`);
      busy = true;
      const captureStarted = performance.now();
      canvas.width = Math.min(video.videoWidth, 1280);
      canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      const captureMs = performance.now() - captureStarted;
      feedFps();
      if (!aiEnabled) {
        busy = false;
        scheduleNextFrame(Math.max(0, frameIntervalMs - (performance.now() - frameStarted)));
        return;
      }
      try {
        const frameTimestamp = new Date().toISOString();
        const encodeStarted = performance.now();
        const image = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
        const encodeMs = performance.now() - encodeStarted;
        const requestStarted = performance.now();
        const response = await fetch(`${aiUrl}/process-frame`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cameraId, idempotencyKey: `${cameraId}:${Date.now()}`, timestamp: frameTimestamp, image }) });
        if (response.ok) {
          frameFailuresRef.current = 0;
          // Keep reporting "degraded" when the trained plate model is missing,
          // even though this frame was processed successfully.
          setEngine(healthRef.current === "degraded" ? "degraded" : "online");
          const event = await response.json();
          const measuredEvent = {
            ...event,
            timings: {
              ...(event.timings || {}),
              browser_capture_ms: Number(captureMs.toFixed(1)),
              browser_encode_ms: Number(encodeMs.toFixed(1)),
              browser_request_ms: Number((performance.now() - requestStarted).toFixed(1)),
              browser_total_ms: Number((performance.now() - frameStarted).toFixed(1)),
            },
          };
          setFrameResult(measuredEvent);
          onFrame?.(measuredEvent);
          if (measuredEvent?.event === "vehicle_detected" || measuredEvent?.plate || measuredEvent?.plateNumber) onDetection?.(measuredEvent);
        } else {
          frameFailuresRef.current += 1;
          if (frameFailuresRef.current >= 2) setEngine("offline");
          setFrameResult({ status: "AI_ERROR", reason: `AI service returned HTTP ${response.status}` });
        }
      } catch (requestError) {
        frameFailuresRef.current += 1;
        if (frameFailuresRef.current >= 2) setEngine("offline");
        setFrameResult({ status: "AI_ERROR", reason: requestError.message || "AI request failed" });
      } finally {
        busy = false;
        scheduleNextFrame(Math.max(0, frameIntervalMs - (performance.now() - frameStarted)));
      }
    };
    scheduleNextFrame(0);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [cameraOn, error, selectedCamera]);
  const restartCamera = () => { setError(""); setAttempt((value) => value + 1); if (!cameraOn) return; };
  const engineNote = error || (engine === "online" ? "AI ENGINE ACTIVE" : engine === "degraded" ? "AI ENGINE ACTIVE - LIMITED: TRAINED PLATE MODEL MISSING" : engine === "offline" ? "AI ENGINE OFFLINE - START THE PYTHON AI SERVICE ON PORT 5001" : aiEnabled ? "Connecting to AI engine..." : "AI processing disabled in config");
  const engineClass = error ? "" : `engine-note ${engine}`;
  const cameraBadge = cameraOn ? (error ? "PERMISSION DENIED" : cameraState) : "OFF";
  const statusClass = error ? "error" : cameraOn ? (cameraState === "CONNECTED" ? "live" : "") : "";
  const validBox = (box) => Array.isArray(box) && box.length === 4 && box.every(Number.isFinite);
  const frameWidth = Number(frameResult?.frame_width) || 1280;
  const frameHeight = Number(frameResult?.frame_height) || 720;
  const vehicleBox = validBox(frameResult?.vehicle_bbox) ? frameResult.vehicle_bbox : null;
  const plateBox = validBox(frameResult?.plate_bbox) ? frameResult.plate_bbox : null;
  const timings = frameResult?.timings || {};
  const measureRows = [["Capture", timings.browser_capture_ms], ["Encode", timings.browser_encode_ms], ["Vehicle", timings.vehicle_detection_ms], ["Plate", timings.plate_detection_ms], ["OCR", timings.ocr_ms], ["Consensus", timings.consensus_ms], ["Database", timings.backend_persist_ms], ["Round trip", timings.browser_total_ms]];
  const readoutText = frameResult?.raw_ocr || frameResult?.rawOcr || frameResult?.plate || frameResult?.plateNumber || "Waiting for a plate read";
  const readoutStatus = frameResult?.persistence_error || frameResult?.reason || frameResult?.status || "Scanning";
  const styling = frameResult?.plate_styling || null;
  const plateCategory = frameResult?.plate_category || styling?.category || "PRIVATE";
  const plateBg = frameResult?.plate_bg_hex || styling?.bg_hex || "#6366F1";
  const plateText = frameResult?.plate_text_hex || styling?.text_hex || "#FFFFFF";

  return (
    <div className="camera-panel oled-chassis">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Realtime Optical Sensor</p>
          <h2>
            Camera monitor{" "}
            <span className={`status-pill camera-state ${statusClass}`}>
              <span className="live-dot" />
              {cameraBadge}
            </span>
          </h2>
        </div>
        <div className="camera-controls">
          <button className={`camera-toggle ${cameraOn ? "on" : ""}`} onClick={toggleCamera}>
            {cameraOn ? <Video size={14} /> : <VideoOff size={14} />} Camera {cameraOn ? "ON" : "OFF"}
          </button>
          {cameraOn && (
            <button className="icon-button" onClick={restartCamera} title="Restart camera">
              <Video size={14} /> Restart
            </button>
          )}
        </div>
      </div>
      {cameras.length > 1 && (
        <div className="camera-selector">
          <label>
            Camera source
            <select value={selectedCamera} onChange={(event) => setSelectedCamera(event.target.value)}>
              {cameras.map((camera) => (
                <option key={camera.deviceId} value={camera.deviceId}>
                  {camera.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className={`camera-stage ${cameraOn && !error ? "camera-live oled-feed-active" : ""}`}>
        {cameraOn && !error ? (
          <>
            <video ref={videoRef} autoPlay playsInline muted className="hardware-video-stream" />

            {/* Tactical Military Reticle Brackets */}
            <div className="hud-corner-bracket top-left" />
            <div className="hud-corner-bracket top-right" />
            <div className="hud-corner-bracket bottom-left" />
            <div className="hud-corner-bracket bottom-right" />
            <div className="hud-reticle-center" />

            <div className="camera-overlay">
              <span>
                <span className="live-dot" /> SENSOR STREAM LIVE
              </span>
              <small className={engineClass}>{engineNote}</small>
            </div>

            {frameResult && (
              <>
                <svg
                  className="camera-detection-boxes"
                  viewBox={`0 0 ${frameWidth} ${frameHeight}`}
                  preserveAspectRatio="xMidYMid slice"
                  role="img"
                  aria-label="Live vehicle and plate detection boxes"
                >
                  {vehicleBox && (
                    <g>
                      <rect
                        x={vehicleBox[0]}
                        y={vehicleBox[1]}
                        width={vehicleBox[2] - vehicleBox[0]}
                        height={vehicleBox[3] - vehicleBox[1]}
                        className="vehicle-detection-box"
                      />
                      <rect
                        x={vehicleBox[0]}
                        y={Math.max(0, vehicleBox[1] - 22)}
                        width={Math.max(80, (frameResult.vehicle_type || "Vehicle").length * 10 + 20)}
                        height={20}
                        fill="rgba(15, 23, 42, 0.85)"
                        rx={3}
                      />
                      <text
                        x={vehicleBox[0] + 6}
                        y={Math.max(14, vehicleBox[1] - 8)}
                        className="vehicle-detection-label"
                        fill="#38BDF8"
                        fontWeight="700"
                        fontSize="11"
                        fontFamily="'JetBrains Mono', monospace"
                      >
                        {frameResult.vehicle_type ? frameResult.vehicle_type.toUpperCase() : "VEHICLE"}
                      </text>
                    </g>
                  )}
                  {plateBox && (
                    <g>
                      <rect
                        x={plateBox[0]}
                        y={plateBox[1]}
                        width={plateBox[2] - plateBox[0]}
                        height={plateBox[3] - plateBox[1]}
                        className="plate-detection-box"
                        style={{ stroke: plateBg, strokeWidth: 3 }}
                      />
                      <rect
                        x={plateBox[0]}
                        y={Math.max(0, plateBox[1] - 24)}
                        width={Math.max(90, (plateCategory.length + 8) * 8)}
                        height={22}
                        fill={plateBg}
                        rx={3}
                      />
                      <text
                        x={plateBox[0] + 6}
                        y={Math.max(15, plateBox[1] - 8)}
                        className="plate-detection-label"
                        fill={plateText}
                        fontWeight="800"
                        fontSize="11"
                        fontFamily="'JetBrains Mono', monospace"
                      >
                        {plateCategory} • {frameResult?.plate || "SCANNING"}
                      </text>
                    </g>
                  )}
                </svg>

                <div className="camera-readout" aria-live="polite">
                  <div className="camera-readout-heading">
                    <strong>
                      {upper(readoutText)}
                      {frameResult?.plate_width_pixels ? ` · ${frameResult.plate_width_pixels}px` : ""}
                    </strong>
                    <div className="camera-readout-tags">
                      {frameResult?.plate && (
                        <span className="plate-category-badge" style={{ background: plateBg, color: plateText }}>
                          {plateCategory}
                        </span>
                      )}
                      <span className="status-sub-pill">
                        {frameResult?.plate ? (upper(readoutStatus) || "RECOGNIZED") : "SCANNING FOR VEHICLE"}
                      </span>
                      {frameResult?.ocr_confidence > 0 && (
                        <span className="confidence-pill">
                          {(Number(frameResult.ocr_confidence) * 100).toFixed(1)}%
                        </span>
                      )}
                      {frameResult?.decision && (
                        <span className={`decision-pill ${cls(frameResult.decision)}`}>
                          {upper(frameResult.decision)}
                        </span>
                      )}
                      {frameResult?.persisted === false && frameResult?.persistence_error && (
                        <span className="error-pill">NOT SAVED</span>
                      )}
                    </div>
                  </div>
                  <div className="camera-timing-grid">
                    {[
                      ["OCR load", startupTimings?.ocr_model_load_ms],
                      ["Plate model load", startupTimings?.plate_model_load_ms],
                      ...measureRows,
                    ]
                      .filter(([, value]) => value !== undefined && value !== null)
                      .map(([label, value]) => (
                        <span key={label}>
                          {label} <b>{(Number(value) / 1000).toFixed(2)}s</b>
                        </span>
                      ))}
                  </div>
                </div>
              </>
            )}
            <div className="camera-stats">
              <span>{resolution || "connecting..."}</span>
              <span>~{fps} fps</span>
            </div>
          </>
        ) : (
          <div className="camera-offline-hud">
            <CarFront size={56} className="camera-pulse-icon" />
            <p>{cameraOn ? "Sensor Hardware Unavailable" : "Camera Sensor Standby"}</p>
            <small>
              {cameraOn ? error || "CLICK RESTART OR VERIFY CAMERA PERMISSIONS." : "INITIALIZE OPTICAL STREAM TO BEGIN LIVE DETECTION."}
            </small>
          </div>
        )}
      </div>
    </div>
  );
}

function Detection({ current }) {
  const activeCurrent = current ? normalizeLiveEvent(current) : null;
  const accessBasis = activeCurrent ? resolveAccessBasis(activeCurrent) : null;
  const recordLocation = activeCurrent ? getRecordLocation(activeCurrent) : null;
  const decision = String(activeCurrent?.decision || "UNKNOWN").toUpperCase();
  const decisionTone = decision === "AUTHORIZED" ? "authorized" : decision === "UNAUTHORIZED" ? "unauthorized" : "unknown";
  const status = String(activeCurrent?.status || "").toUpperCase();
  const plateVerified = Boolean(activeCurrent && isIndianPlateFormat(activeCurrent.plateNumber) && activeCurrent.format_valid !== false
    && !["NO_VEHICLE", "NO_PLATE", "OCR_FAILED", "OCR_UNCERTAIN", "INVALID_PLATE"].includes(status));

  return (
    <div className="detection-panel oled-chassis">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Realtime AI Telemetry</p>
          <h2>Current detection</h2>
        </div>
        <Activity size={19} className="signal-pulse" />
      </div>
      {activeCurrent ? (
        <>
          <div className={`decision ${decisionTone} ${cls(activeCurrent.status)}`}>
            <div className="decision-header-bar">
              <span>LIVE DATA - {upper(activeCurrent.status)}</span>
              <span className={`access-basis-pill ${accessBasis.tone}`}>{accessBasis.label}</span>
            </div>
            <strong>{upper(activeCurrent.plateNumber || "NO READABLE PLATE")}</strong>
          </div>
          <dl>
            <div>
              <dt>Owner</dt>
              <dd>{upper(activeCurrent.owner || activeCurrent.ownerName || "Unknown")}</dd>
            </div>
            <div>
              <dt>{plateVerified ? "Access basis" : "Verification"}</dt>
              <dd>
                {plateVerified
                  ? <><span className={`access-basis-pill ${accessBasis.tone}`}>{accessBasis.label}</span>{activeCurrent.accessReason && <small className="muted-sm">{activeCurrent.accessReason}</small>}</>
                  : <small className="muted-sm">{activeCurrent.accessReason || (activeCurrent.plateNumber ? "Plate could not be verified; access was not checked." : "No readable plate; access was not checked.")}</small>}
              </dd>
            </div>
            {recordLocation && <div>
              <dt>{recordLocation.label}</dt>
              <dd>{upper(recordLocation.value)}</dd>
            </div>}
            <div>
              <dt>OCR text</dt>
              <dd>{upper(activeCurrent.raw_ocr || activeCurrent.rawOcr || activeCurrent.plateNumber || "-")}</dd>
            </div>
            <div>
              <dt>OCR confidence</dt>
              <dd>{activeCurrent.ocrConfidence > 0 ? `${(activeCurrent.ocrConfidence * 100).toFixed(1)}%` : "N/A"}</dd>
            </div>
            <div>
              <dt>Decision</dt>
              <dd>{upper(activeCurrent.decision || "UNKNOWN")}</dd>
            </div>
            <div>
              <dt>Purpose</dt>
              <dd>{upper(activeCurrent.purpose || "Unknown")}</dd>
            </div>
            <div>
              <dt>Detected at</dt>
              <dd>{activeCurrent.timestamp ? new Date(activeCurrent.timestamp).toLocaleString() : "-"}</dd>
            </div>
          </dl>
        </>
      ) : (
        <div className="empty">No detections yet. Turn on the live camera or start the Python AI service to begin streaming.</div>
      )}
    </div>
  );
}
function Dashboard({ stats, detections, current, cameraOn, toggleCamera, onDetection, onFrame, openLookup, visits }) { const prefersReduced = useReducedMotion(); const cards = [["Detected today", stats.total, CarFront], ["Registered vehicles", stats.vehicles, CarFront], ["Visits today", stats.visits, Activity], ["Authorized today", stats.authorized, ShieldCheck], ["Unauthorized today", stats.unauthorized, ShieldX], ["Unknown today", stats.unknown, CircleAlert], ["Inside now", stats.inside, Activity]]; return <><Actions openLookup={openLookup} /><section className="stat-grid">{cards.map(([label, value, Icon]) => <motion.div className="stat" key={label} whileHover={prefersReduced ? {} : { y: -4 }} transition={{ type: "spring", stiffness: 380, damping: 22 }}><div className="stat-icon"><Icon size={18} /></div><span>{label}</span><strong key={value} className="stat-value">{value}</strong></motion.div>)}</section><section className="content-grid"><Camera cameraOn={cameraOn} toggleCamera={toggleCamera} onDetection={onDetection} onFrame={onFrame} /><Detection current={current} /></section><VehicleVisitTable visits={visits} vehicles={getVehiclesSync()} title="Live vehicle activity" /></>; }
function resolvedHistoryStatus(item) {
  const stored = String(item.status || item.authorization_status || item.decision || "").toUpperCase();
  if (stored) return stored;
  const plate = normalizePlate(item.plateNumber || item.plate_number);
  const at = item.entryTime || item.entry_time || item.timestamp || new Date();
  const access = evaluateAccessSync(plate, at);
  return access.status || "UNKNOWN";
}

function currentRegistryStatus(plate, vehicles = getVehiclesSync(), invitations = getCollection("invitations")) {
  const normalizedPlate = normalizePlate(plate);
  const vehicle = vehicles.find((item) => normalizePlate(item.plateNumber || item.plate_number) === normalizedPlate);
  if (vehicle) return String(vehicle.status || "").toUpperCase() === "BLOCKED" ? "BLOCKED" : "REGISTERED";

  const matchingInvitations = invitations.filter((item) => normalizePlate(item.plateNumber || item.plate_number) === normalizedPlate);
  const now = Date.now();
  const isInWindow = (item) => {
    const start = Date.parse(item.startAt || item.start_at || "");
    const end = Date.parse(item.endAt || item.end_at || "");
    return (!Number.isFinite(start) || start <= now) && (!Number.isFinite(end) || end >= now);
  };
  if (matchingInvitations.some((item) => item.status === "ACTIVE" && isInWindow(item))) return "INVITED";
  if (matchingInvitations.some((item) => item.status === "ACTIVE" && Date.parse(item.startAt || item.start_at || "") > now)) return "INVITATION SCHEDULED";
  if (matchingInvitations.some((item) => ["BLOCKED", "CANCELLED"].includes(String(item.status).toUpperCase()))) return "INVITATION BLOCKED";
  return matchingInvitations.length ? "INVITATION EXPIRED" : "UNREGISTERED";
}

function visitRow(visit, vehicles, invitations, now) {
  const plate = visit.plateNumber || visit.plate_number || "-";
  const normalizedPlate = normalizePlate(plate);
  const vehicle = vehicles.find((item) => normalizePlate(item.plateNumber || item.plate_number) === normalizedPlate);
  const entry = visit.entryTime || visit.entry_time || visit.timestamp;
  const exit = visit.exitTime || visit.exit_time;
  const duration = visit.durationMinutes ?? visit.duration_minutes;
  return {
    id: visit.id || `${plate}-${entry}`,
    plate,
    owner: vehicle?.ownerName || vehicle?.owner_name || visit.ownerName || visit.owner_name || "Unknown",
    vehicleType: vehicle?.vehicleType || vehicle?.vehicle_type || visit.vehicleType || visit.vehicle_type || "Unknown",
    purpose: visit.purpose || vehicle?.purpose || "-",
    entry,
    exit,
    duration: formatVisitDuration(entry, exit, duration, now),
    visitStatus: exit ? "EXITED" : "INSIDE",
    status: resolvedHistoryStatus({ ...visit, plateNumber: plate, entryTime: entry }),
    registryStatus: currentRegistryStatus(plate, vehicles, invitations),
  };
}

function VehicleVisitTable({ visits = [], vehicles = [], title = "Vehicle activity" }) {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [sort, setSort] = useState({ key: "entry", direction: "desc" });
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!visits.some((visit) => !(visit.exitTime || visit.exit_time))) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [visits]);
  const invitations = getCollection("invitations");
  const rows = visits.map((visit) => visitRow(visit, vehicles, invitations, now));
  const filtered = rows.filter((row) => `${row.plate} ${row.owner}`.toLowerCase().includes(debouncedSearch.trim().toLowerCase())).sort((left, right) => { const a = sort.key === "entry" ? new Date(left.entry || 0).getTime() : String(left[sort.key] ?? "").toLowerCase(); const b = sort.key === "entry" ? new Date(right.entry || 0).getTime() : String(right[sort.key] ?? "").toLowerCase(); const result = a < b ? -1 : a > b ? 1 : 0; return sort.direction === "asc" ? result : -result; });
  const pageCount = Math.max(1, Math.ceil(filtered.length / 25));
  const visible = filtered.slice((Math.min(page, pageCount) - 1) * 25, Math.min(page, pageCount) * 25);
  const columns = [["plate", "Plate"], ["owner", "Owner"], ["vehicleType", "Vehicle Type"], ["purpose", "Purpose"], ["entry", "Entry Time"], ["exit", "Exit Time (estimated)"], ["duration", "Duration"], ["visitStatus", "Visit Status"], ["registryStatus", "Registry"], ["status", "Access Status"]];
  const setSortKey = (key) => { setPage(1); setSort((current) => ({ key, direction: current.key === key && current.direction === "asc" ? "desc" : "asc" })); };
  const exportRows = filtered.map((row) => ({ Plate: row.plate, Owner: row.owner, "Vehicle Type": row.vehicleType, Purpose: row.purpose, "Entry Time": formatVisitTimestamp(row.entry), "Exit Time (estimated)": formatVisitTimestamp(row.exit), Duration: row.duration, "Visit Status": row.visitStatus, Registry: row.registryStatus, "Access Status": row.status }));
  const exported = () => { setExporting(""); setMessage("Report downloaded"); window.setTimeout(() => setMessage(""), 2400); };
  const exportExcel = async () => { setExporting("excel"); try { const XLSX = await import("xlsx-js-style"); const worksheet = XLSX.utils.json_to_sheet(exportRows); const headers = Object.keys(exportRows[0] || { Plate: "" }); headers.forEach((header, index) => { const cell = worksheet[XLSX.utils.encode_cell({ r: 0, c: index })]; if (cell) cell.s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "5B5FEF" } } }; }); worksheet["!cols"] = headers.map(() => ({ wch: 22 })); const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, "Vehicle Report"); XLSX.writeFile(workbook, `nexplate-report-${new Date().toISOString().slice(0, 10)}.xlsx`); exported(); } catch (error) { setExporting(""); setMessage(error.message || "Excel export failed"); } };
  const exportPdf = async () => { setExporting("pdf"); try { const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]); const document = new jsPDF({ orientation: "landscape" }); document.setFontSize(15); document.text("NexPlate AI - Vehicle Report", 14, 15); document.setFontSize(9); document.text(`Exported ${new Date().toLocaleString()}${search ? ` | Search: ${search}` : ""}`, 14, 22); autoTable(document, { head: [Object.keys(exportRows[0] || { Plate: "" })], body: exportRows.map((row) => Object.values(row)), startY: 28, styles: { fontSize: 8 }, headStyles: { fillColor: [91, 95, 239] }, margin: { left: 10, right: 10 }, showHead: "everyPage" }); document.save(`nexplate-report-${new Date().toISOString().slice(0, 10)}.pdf`); exported(); } catch (error) { setExporting(""); setMessage(error.message || "PDF export failed"); } };
  return <section className="table-panel live-table">
    <div className="section-heading">
      <div>
        <p className="eyebrow">Realtime records <span className="live-label">
          <span className="live-dot" /> Live</span>
        </p>
        <h2>{title}</h2>
      </div>
      <div className="table-tools">
        <span className="table-count">{filtered.length} records</span>
        <button type="button" disabled={Boolean(exporting)} onClick={exportExcel}>{exporting === "excel" ? "Exporting..." : "Export Excel"}</button>
        <button type="button" disabled={Boolean(exporting)} onClick={exportPdf}>{exporting === "pdf" ? "Exporting..." : "Export PDF"}</button>
      </div>
    </div>
    <div className="table-search">
      <Search size={15} />
      <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search plate or owner" />
    </div>
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{columns.map(([key, label]) => <th key={key}>
            <button type="button" className="sort-button" onClick={() => setSortKey(key)}>{label}{sort.key === key ? (sort.direction === "asc" ? " " : " ") : ""}</button>
          </th>)}</tr>
        </thead>
        <tbody>{visible.map((row) => <tr key={row.id}>
          <td className="plate">{upper(row.plate)}</td>
          <td>{row.owner}</td>
          <td>{row.vehicleType}</td>
          <td>{row.purpose}</td>
          <td>{formatVisitTimestamp(row.entry)}</td>
          <td>{formatVisitTimestamp(row.exit)}</td>
          <td>{row.duration}</td>
          <td><span className={`badge ${cls(row.visitStatus)}`}>{row.visitStatus}</span></td>
          <td><span className={`badge ${cls(row.registryStatus)}`}>{upper(row.registryStatus)}</span></td>
          <td>
            <span className={`badge ${cls(row.status)}`}>{upper(row.status)}</span>
          </td>
        </tr>)}</tbody>
      </table>{!visible.length && <div className="empty">No vehicle or visit records match the current search.</div>}</div>
    <div className="table-footer">
      <span>{message || `Page ${Math.min(page, pageCount)} of ${pageCount}`}</span>
      <div className="actions">
        <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
        <button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)}>Next</button>
      </div>
    </div>
  </section>;
}
function EventTable({ detections }) { return <VehicleVisitTable title="Detection and visit activity" visits={detections.map((detection) => ({ ...detection, entryTime: detection.entryTime || detection.timestamp, status: detection.status || detection.decision }))} vehicles={getVehiclesSync()} />; }
function Live({ current, cameraOn, toggleCamera, onDetection, onFrame, openLookup }) { return <><Actions openLookup={openLookup} /><section className="content-grid"><Camera cameraOn={cameraOn} toggleCamera={toggleCamera} onDetection={onDetection} onFrame={onFrame} /><Detection current={current} /></section></>; }
function Vehicles({ vehicles, query, setQuery, nav, notify, select }) {
  return <section className="page-panel"><div className="section-heading"><div><p className="eyebrow">Registry</p><h2>Vehicle records <span className="demo-chip">{vehicles.length} CURRENT</span></h2></div><button onClick={() => nav("Register Vehicle")}><Plus size={15} /> Register vehicle</button></div><label className="search-box"><Search size={16} /><VehicleAutocomplete vehicles={getVehiclesSync()} value={query} onChange={setQuery} onSelect={(vehicle) => { setQuery(vehicle.plateNumber); select(vehicle.plateNumber); }} onExactMismatch={() => undefined} placeholder="Search plate, vehicle ID, owner, customer ID, phone, type or purpose" /></label><div className="table-wrap"><table><thead><tr><th>Plate</th><th>Vehicle ID</th><th>Type</th><th>Make</th><th>Owner</th><th>Customer ID</th><th>Site</th><th>Purpose</th><th>Status</th><th>Actions</th></tr></thead><tbody>{vehicles.map((vehicle) => <tr key={vehicle.id} onClick={() => select(vehicle.plateNumber)}><td className="plate">{vehicle.plateNumber}</td><td className="plate">{vehicle.vehicleCode || vehicle.vehicle_code || "-"}</td><td>{vehicle.vehicleType}</td><td>{vehicle.make || "-"} {vehicle.model || ""}</td><td>{vehicle.ownerName}</td><td className="plate">{vehicle.customerCode || vehicle.customer_code || "-"}</td><td>{vehicle.houseNo || vehicle.house_no || "-"}</td><td>{vehicle.purpose || "-"}</td><td><span className={`badge ${cls(vehicle.status)}`}>{vehicle.status}</span></td><td><button className="table-action" disabled={vehicle.status === "BLOCKED"} onClick={(event) => { event.stopPropagation(); void blockVehicle(vehicle.id).then(() => notify("Vehicle blocked")).catch((error) => notify(error.message || "Block failed")); }}><LockKeyhole size={13} /> Block</button></td></tr>)}</tbody></table>{!vehicles.length && <div className="empty">No vehicles found. {query ? "Try a different search." : "Register your first vehicle."}</div>}</div></section>;
}
function RegistrationTools({ notify }) {
  const [status, setStatus] = useState("");
  const importing = status.indexOf("Importing") === 0;
  const template = [{ plateNumber: "", vehicleType: "", make: "", model: "", color: "", ownerName: "", ownerPhone: "", driverName: "", driverPhone: "", purpose: "", accessType: "", validFrom: "", password: "" }];
  const download = () => downloadCsv("vehicle-registration-template.csv", template);
  const importCsv = (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const rows = parseCsv(String(reader.result || ""));
      if (!rows.length) { setStatus("CSV must have a header row and at least one vehicle"); return; }
      setStatus("Importing " + rows.length + " vehicles...");
      let ok = 0;
      const errors = [];
      for (const row of rows) {
        try {
          await createVehicle(row, row.password || "");
          ok += 1;
        } catch (error) {
          errors.push((row.plateNumber || "row") + ": " + (error.message || "failed"));
        }
      }
      setStatus(ok + " of " + rows.length + " registered" + (errors.length ? " · " + errors[0] : ""));
      notify(ok + " vehicle(s) registered to the Supabase registry" + (errors.length ? " · " + errors[0] : ""));
    };
    reader.readAsText(file);
    event.target.value = "";
  };
  return <div className="registration-tools"><button type="button" onClick={download}><Download size={14} /> Template</button><label className="file-button">{importing ? "Importing..." : "Import CSV"}<input type="file" accept=".csv" disabled={importing} onChange={importCsv} /></label><small className="muted-note">Fill the blank template with valid records and unique passwords before importing.</small>{status && <small className="import-status">{status}</small>}</div>;
}
function Registration({ nav, notify, vehicles }) {
  const [mode, setMode] = useState("NEW");
  const [customer, setCustomer] = useState(null);
  const [form, setForm] = useState({ plateNumber: "", vehicleType: "Car", vehicleTypeDetail: "", make: "", model: "", color: "", ownerName: "", ownerPhone: "", ownerEmail: "", houseNo: "", driverName: "", driverPhone: "", purpose: "Employee", accessType: "Permanent", validFrom: "", validUntil: "", password: "" });
  const [customerQuery, setCustomerQuery] = useState("");
  const debouncedCustomerQuery = useDebouncedValue(customerQuery);
  const change = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const customerMatches = debouncedCustomerQuery.length > 1 ? vehicles.filter((vehicle) => [vehicle.ownerName, vehicle.ownerPhone, vehicle.customerCode, vehicle.ownerEmail, vehicle.houseNo].some((value) => String(value || "").toLowerCase().includes(debouncedCustomerQuery.toLowerCase()))).slice(0, 6) : [];
  const selectCustomer = (vehicle) => { setCustomer(vehicle); setCustomerQuery(vehicle.ownerName || vehicle.customerCode || ""); setForm((current) => ({ ...current, ownerName: vehicle.ownerName || "", ownerPhone: vehicle.ownerPhone || "", ownerEmail: vehicle.ownerEmail || vehicle.owner_email || "", houseNo: vehicle.houseNo || vehicle.house_no || "" })); };

  const previewPlate = normalizePlate(form.plateNumber);
  const isPlateValid = isIndianPlateFormat(previewPlate);

  const submit = async (event) => {
    event.preventDefault();
    const plateNumber = normalizePlate(form.plateNumber);
    if (!plateNumber || !form.make || !form.model) return notify("Plate number, make, and model are required");
    if (mode === "NEW" && (!form.ownerName || !form.password)) return notify("Customer name and password are required");
    if (mode === "EXISTING" && !customer) return notify("Select an existing customer first");
    const customerCode = customer?.customerCode || (!getAccessToken() && mode === "NEW" ? generateCustomerCode() : null);
    try {
      const resolvedType = form.vehicleType === "Other" && form.vehicleTypeDetail.trim() ? form.vehicleTypeDetail.trim() : form.vehicleType;
      const createdVehicle = await createVehicle({
        ...form,
        plateNumber,
        vehicleType: resolvedType,
        validUntil: null,
        customerId: customer?.customer_id || customer?.customerId,
        registryCustomerId: mode === "EXISTING" ? customer?.registryCustomerId || customer?.registry_customer_id : null,
        customerCode,
        status: "AUTHORIZED",
        demoData: false,
        ownerEmail: form.ownerEmail,
      }, mode === "NEW" ? form.password : "");
      const savedCustomerCode = createdVehicle.customerCode || createdVehicle.customer_code || customerCode;
      const savedVehicleCode = createdVehicle.vehicleCode || createdVehicle.vehicle_code;
      notify(`${savedVehicleCode ? `Vehicle ID: ${savedVehicleCode}. ` : ""}${savedCustomerCode ? `Customer ID: ${savedCustomerCode}` : "Vehicle registered."}`);
      nav("Vehicles");
    } catch (error) { notify(error.message || "Registration failed"); }
  };
  const fields = [["plateNumber", "License plate *"], ["make", "Vehicle make *"], ["model", "Vehicle model *"], ["color", "Color"], ["ownerEmail", "Email"], ["validFrom", "Valid from"]];
  return (
    <section className="page-panel registration">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Registry portal</p>
          <h2>{mode === "NEW" ? "Register vehicle and customer" : "Add vehicle to existing customer"}</h2>
        </div>
        <RegistrationTools notify={notify} />
      </div>

      <div className="auth-switch registration-mode">
        <button type="button" className={mode === "NEW" ? "active" : ""} onClick={() => setMode("NEW")}>New Customer</button>
        <button type="button" className={mode === "EXISTING" ? "active" : ""} onClick={() => setMode("EXISTING")}>Existing Customer</button>
      </div>

      {previewPlate && (
        <div className="plate-preview-card">
          <div className="hsrp-badge">
            <div className="hsrp-ind-strip">
              <div className="hsrp-ashoka-circle" />
              <span>IND</span>
            </div>
            <div className="hsrp-number">{previewPlate}</div>
          </div>
          <div className="plate-meta-info">
            <span className="plate-meta-state">{isPlateValid ? "✔ Valid Indian Registration Format" : "Entering Registration Plate..."}</span>
            <span className="plate-meta-format">{isPlateValid ? "Eligible for automatic camera recognition and gate authorization" : "Standard: 2 Letters (State) + 1-2 Digits + Series + Number"}</span>
          </div>
        </div>
      )}

      {mode === "EXISTING" && (
        <div className="customer-picker">
          <input value={customerQuery} onChange={(event) => { setCustomerQuery(event.target.value); setCustomer(null); }} placeholder="Search existing customer by name, phone, or Customer ID" />
          {customerMatches.length > 0 && (
            <div className="suggestion-menu">
              {customerMatches.map((vehicle) => (
                <button type="button" key={vehicle.id} onClick={() => selectCustomer(vehicle)}>
                  <strong>{vehicle.ownerName}</strong>
                  <small>{vehicle.customerCode || "Customer"} · {vehicle.plateNumber}</small>
                </button>
              ))}
            </div>
          )}
          {customer && (
            <div className="customer-summary">
              <strong>{customer.ownerName}</strong>
              <span>{customer.houseNo || "Site not set"} · {customer.ownerPhone || "Phone not set"}</span>
              <small>{vehicles.filter((vehicle) => vehicle.customer_id === customer.customer_id || vehicle.ownerName === customer.ownerName).map((vehicle) => `${vehicle.plateNumber} · ${vehicle.vehicleType}`).join(" | ")}</small>
            </div>
          )}
        </div>
      )}

      <form onSubmit={submit}>
        <div className="form-grid">
          {mode === "NEW" && (
            <>
              <label>Owner name *<input name="ownerName" value={form.ownerName} onChange={change} required placeholder="Owner name" /></label>
              <label>Owner phone<input name="ownerPhone" value={form.ownerPhone} onChange={change} placeholder="Phone" /></label>
              <label>Owner email<input name="ownerEmail" value={form.ownerEmail} onChange={change} placeholder="Email" type="email" /></label>
              <label>Site / unit<input name="houseNo" value={form.houseNo} onChange={change} placeholder="Site or unit" /></label>
              <label>Driver name<input name="driverName" value={form.driverName} onChange={change} placeholder="Driver name" /></label>
              <label>Driver phone<input name="driverPhone" value={form.driverPhone} onChange={change} placeholder="Driver phone" /></label>
              <label>Customer password *<input type="password" name="password" value={form.password} onChange={change} required placeholder="Customer password" /></label>
            </>
          )}
          {fields.map(([name, label]) => (
            <label key={name}>
              {label}
              <input type={name.startsWith("valid") ? "date" : "text"} name={name} value={form[name]} onChange={change} required={name === "plateNumber" || name === "make" || name === "model"} placeholder={label} />
            </label>
          ))}
          <label>Vehicle type
            <select name="vehicleType" value={form.vehicleType} onChange={change}>{typesForForm.map((item) => <option key={item} value={item}>{item}</option>)}</select>
            {form.vehicleType === "Other" && <input name="vehicleTypeDetail" className="optional-type-input" value={form.vehicleTypeDetail} onChange={change} placeholder="Optional type" />}
          </label>
          <Select name="purpose" value={form.purpose} onChange={change} values={["Resident", "Employee", "Student", "Visitor", "Delivery", "Faculty", "Maintenance", "Official", "Emergency", "Guest", "Service"]} label="Purpose" />
          <Select name="accessType" value={form.accessType} onChange={change} values={["Permanent", "Temporary", "Invitation Based"]} label="Access type" />
        </div>
        <div className="form-footer">
          <span>{mode === "NEW" ? "Customer ID is generated on save." : `Selected customer: ${customer?.ownerName || "none"}`}</span>
          <button type="submit"><UserPlus size={15} /> {mode === "NEW" ? "Save vehicle and account" : `Add Vehicle to ${customer?.ownerName || "customer"}`}</button>
        </div>
      </form>
    </section>
  );
}
function Select({ name, value, onChange, values, label }) { return <label>{label}<select name={name} value={value} onChange={onChange}>{values.map((item) => { const optionValue = String(item).includes("|") ? String(item).split("|")[0] : item; const optionLabel = String(item).includes("|") ? String(item).split("|").slice(1).join("|") : item; return <option key={optionValue} value={optionValue}>{optionLabel}</option>; })}</select></label>; }
function Validator({ vehicles, nav }) {
  const [plate, setPlate] = useState("");
  const [result, setResult] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [exactError, setExactError] = useState("");
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState("local");
  const check = async (event) => {
    event?.preventDefault();
    const normalized = normalizePlate(plate);
    setExactError("");
    if (!normalized) return;
    setLoading(true);
    try {
      const valid = isIndianPlateFormat(normalized);
      const context = await getPlateContextAPI(normalized);
      let vehicle = null;
      let visits = [];
      let detections = [];
      let allInvitations = [];
      let activeInvitation = null;
      let access = null;
      if (context) {
        vehicle = context.vehicle;
        visits = context.visits || [];
        detections = context.detections || [];
        allInvitations = context.invitations || [];
        activeInvitation = context.activeInvitation || null;
        access = context.access;
        setSource("API");
      } else {
        vehicle = vehicles.find((item) => item.plateNumber === normalized);
        if (vehicle) {
          visits = getCollection("visits").filter((v) => v.plateNumber === vehicle.plateNumber);
          detections = getVehicleDetections(vehicle.plateNumber);
          allInvitations = getCollection("invitations").filter((inv) => normalizePlate(inv.plateNumber) === normalizePlate(vehicle.plateNumber));
          activeInvitation = allInvitations.find((inv) => inv.status === "ACTIVE" && new Date(inv.endAt) > new Date());
        }
        access = vehicle ? evaluateAccessSync(vehicle.plateNumber) : null;
        setSource("LOCAL");
      }
      let decision = access?.decision || "UNKNOWN";
      let reason = access?.reason || "";
      if (!vehicle && !activeInvitation) {
        if (access && access.status !== "UNREGISTERED") { decision = access.decision; reason = access.reason || ""; }
        else { decision = valid ? "UNREGISTERED" : "INVALID_PLATE"; reason = valid ? "Vehicle is not registered and has no active invitation." : "Plate format does not match known patterns."; }
      }
      const currentInvitation = allInvitations.find((invitation) => invitation.status === "ACTIVE" && new Date(invitation.start_at || invitation.startAt) <= new Date() && new Date(invitation.end_at || invitation.endAt) >= new Date()) || activeInvitation;
      const latestInvitation = [...allInvitations].sort((left, right) => new Date(right.end_at || right.endAt || right.created_at || right.createdAt || 0) - new Date(left.end_at || left.endAt || left.created_at || left.createdAt || 0))[0] || null;
      if (!vehicle && currentInvitation && access?.decision === "AUTHORIZED") {
        decision = "AUTHORIZED";
        reason = access.reason || "Active invitation is valid for the current time";
      }
      setResult({ valid, vehicle, normalized, decision, reason, visits: visits.slice(0, 30), detections: detections.slice(0, 30), allInvitations, activeInvitation: currentInvitation, latestInvitation, access, invitations: allInvitations });
    } finally {
      setLoading(false);
    }
  };
  const maskPhone = (phone) => { const value = String(phone || ""); return value.length > 4 && !revealed ? `\u2022\u2022\u2022\u2022\u2022\u2022${value.slice(-4)}` : value || "Not available"; };
  const decisionClass = (d) => d === "AUTHORIZED" ? "authorized" : d === "UNAUTHORIZED" ? "unauthorized" : d === "INVALID_PLATE" ? "invalid-plate" : "ocr-failed";
  const now = new Date();
  const timeValidFor = (inv) => { if (!inv) return "—"; const start = new Date(inv.start_at || inv.startAt); const end = new Date(inv.end_at || inv.endAt); return now >= start && now <= end ? "VALID" : "OUTSIDE WINDOW"; };
  const licenseContext = (inv) => { if (!inv) return "—"; const start = new Date(inv.start_at || inv.startAt); const end = new Date(inv.end_at || inv.endAt); return `${start.toLocaleString()} → ${end.toLocaleString()}`; };
  return <section className="page-panel validator-page"><p className="eyebrow">Manual vehicle verification</p><h2>Vehicle Verification Center</h2><form className="validator-input" onSubmit={check}><VehicleAutocomplete vehicles={vehicles} value={plate} onChange={(value) => { setPlate(value); setExactError(""); }} onSelect={(vehicle) => { setPlate(vehicle.plateNumber); setExactError(""); }} onExactMismatch={(value) => setExactError(`No exact match for '${value}' \u2014 check the plate number`)} placeholder="AP12JA1234" /><button type="submit">{loading ? "Checking..." : "Check plate"}</button></form>{exactError && <p className="auth-error">{exactError}</p>}{result && <div style={{ marginTop: 20, display: "grid", gap: 18 }}>
    <div className={`decision ${decisionClass(result.decision)}`}><span>Verification result · {source === "API" ? "LIVE DATABASE" : "LOCAL CACHE"}</span><strong>{result.decision.replace(/_/g, " ")}</strong><span style={{ marginTop: 6, fontSize: 12 }}>{result.reason}</span></div>
    {!result.vehicle && result.decision !== "AUTHORIZED" && !result.activeInvitation && <div className="validation-empty"><CircleAlert size={24} /><strong>{result.valid ? "Not found in registry" : "Invalid plate format"}</strong><span>{result.valid ? `${result.normalized} is a valid format but is not registered and has no active invitation.` : "This plate does not match a supported format."}</span><button type="button" onClick={() => nav("Register Vehicle")}>Register this vehicle</button></div>}
    <div className="validator-time-card"><span><strong>CURRENT TIME</strong><em>{now.toLocaleString()}</em></span>{result.activeInvitation ? <span><strong>INVITATION WINDOW</strong><em>{licenseContext(result.activeInvitation)}</em></span> : <span><strong>REGISTRATION</strong><em>{result.vehicle ? `${result.vehicle.plateNumber} · ${result.vehicle.status}` : "NOT REGISTERED"}</em></span>}<span><strong>TIME CHECK</strong><em className={timeValidFor(result.activeInvitation) === "VALID" ? "ok" : "bad"}>{result.activeInvitation ? timeValidFor(result.activeInvitation) : result.vehicle ? "PERMISSION CHECK" : "N/A"}</em></span></div>
    <div className="profile-grid">
      <Info title="AI / OCR" values={[["Normalized plate", result.normalized], ["Format valid", result.valid ? "Yes" : "No"], ["Database", result.vehicle ? "REGISTERED" : "NOT FOUND"], ["Raw OCR", result.detections?.[0]?.raw_ocr || "-"], ["OCR confidence", result.detections?.[0]?.ocr_confidence ? `${(Number(result.detections[0].ocr_confidence) * 100).toFixed(1)}%` : "-"], ["Last status", result.detections?.[0]?.status || "-"]]} />
      {result.vehicle && <Info title="Vehicle" values={[["Plate", result.vehicle.plateNumber], ["Type", result.vehicle.vehicleType || "-"], ["Make / model", `${result.vehicle.make || "-"} ${result.vehicle.model || ""}`], ["Color", result.vehicle.color || "-"], ["Purpose", result.vehicle.purpose || "-"], ["Status", result.vehicle.status || "-"]]} />}
      {result.vehicle && <Info title="Customer" values={[["Customer ID", result.vehicle.customerCode || result.vehicle.customer_id || "-"], ["Owner", result.vehicle.ownerName], ["Location / unit", result.vehicle.houseNo || "-"], ["Phone", maskPhone(result.vehicle.ownerPhone)], ["Email", result.vehicle.ownerEmail || "-"]]} />}
      {result.vehicle && <Info title="Driver" values={[["Driver name", result.vehicle.driverName || "—"], ["Driver phone", maskPhone(result.vehicle.driverPhone)], ["Registration", result.vehicle.registrationStatus || result.vehicle.status || "-"], ["Access type", result.vehicle.accessType || "-"]]} />}
      {result.vehicle && <Info title="Permission" values={[["Valid from", result.vehicle.validFrom || result.vehicle.valid_from ? new Date(result.vehicle.validFrom || result.vehicle.valid_from).toLocaleString() : "-"], ["Valid until", result.vehicle.validUntil || result.vehicle.valid_until ? new Date(result.vehicle.validUntil || result.vehicle.valid_until).toLocaleString() : "-"], ["Decision", result.decision], ["Reason", result.reason]]} />}
      {result.latestInvitation && <Info title="Invitation" values={[["Status", result.latestInvitation.status || "-"], ["Visitor", result.latestInvitation.person || result.latestInvitation.visitorName || "-"], ["Vehicle type", result.latestInvitation.vehicle_type || result.latestInvitation.vehicleType || "-"], ["Purpose", result.latestInvitation.purpose || "-"], ["Description", result.latestInvitation.purposeDescription || result.latestInvitation.purpose_description || "-"], ["Invited by", result.latestInvitation.invitedBy || result.latestInvitation.invited_by_role || "-"], ["Customer / owner", result.latestInvitation.owner_id || result.latestInvitation.ownerId || "-"], ["Destination", result.latestInvitation.destination || result.latestInvitation.destination_unit || "-"], ["Start", licenseContext(result.latestInvitation)?.split("→")[0] || "-"], ["End", licenseContext(result.latestInvitation)?.split("→")[1] || "-"], ["Time validity", result.activeInvitation ? timeValidFor(result.activeInvitation) : timeValidFor(result.latestInvitation)]]} />}
    </div>
    {result.allInvitations.length > 0 && <div className="history-block"><div className="section-heading"><h2>Invitations</h2><span>{result.allInvitations.length} total · {result.allInvitations.filter((inv) => inv.status === "ACTIVE").length} active</span></div><div className="table-wrap"><table><thead><tr><th>Visitor</th><th>Vehicle</th><th>Purpose</th><th>Start</th><th>End</th><th>Status</th><th>Invited by</th></tr></thead><tbody>{result.allInvitations.slice(0, 10).map((inv) => <tr key={inv.id}><td>{inv.person || inv.visitorName || "-"}</td><td className="plate">{inv.plateNumber || inv.plate_number}</td><td>{inv.purpose || "-"}</td><td>{new Date(inv.startAt || inv.start_at).toLocaleString()}</td><td>{new Date(inv.endAt || inv.end_at).toLocaleString()}</td><td><span className={`badge ${cls(inv.status)}`}>{inv.status}</span></td><td>{inv.invitedBy || inv.created_by || "-"}</td></tr>)}</tbody></table></div></div>}
    {result.visits.length > 0 && <div className="history-block"><div className="section-heading"><h2>Recent visits</h2><span>{result.visits.length} records · newest first</span></div><div className="table-wrap"><table><thead><tr><th>Date</th><th>Entry</th><th>Exit</th><th>Duration</th><th>Status</th></tr></thead><tbody>{result.visits.slice(0, 10).map((visit) => <tr key={visit.id}><td>{new Date(visit.entryTime || visit.entry_time).toLocaleDateString()}</td><td>{new Date(visit.entryTime || visit.entry_time).toLocaleTimeString()}</td><td>{visit.exitTime || visit.exit_time ? new Date(visit.exitTime || visit.exit_time).toLocaleTimeString() : "Inside"}</td><td>{visit.durationMinutes ? `${visit.durationMinutes} min` : "-"}</td><td><span className={`badge ${cls(visit.status || visit.authorization_status)}`}>{visit.status || visit.authorization_status || "-"}</span></td></tr>)}</tbody></table></div></div>}
    {result.detections.length > 0 && <div className="history-block"><div className="section-heading"><h2>Detection / access history</h2><span>{result.detections.length} records</span></div><div className="table-wrap"><table><thead><tr><th>Time</th><th>Status</th><th>Decision</th><th>Confidence</th><th>Camera</th></tr></thead><tbody>{result.detections.slice(0, 10).map((detection) => <tr key={detection.id}><td>{new Date(detection.detected_at || detection.timestamp).toLocaleString()}</td><td><span className={`badge ${cls(detection.status)}`}>{detection.status}</span></td><td>{detection.decision || "-"}</td><td>{detection.ocr_confidence ? `${(Number(detection.ocr_confidence) * 100).toFixed(1)}%` : "-"}</td><td>{detection.camera_id || "-"}</td></tr>)}</tbody></table></div></div>}
  </div>}</section>;
}
function Alerts({ alerts }) {
  const [error, setError] = useState("");
  const acknowledge = async (id) => {
    try {
      await markAlertRead(id);
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Could not acknowledge this alert.");
    }
  };
  return (
    <section className="page-panel">
      <div className="section-heading">
        <div><p className="eyebrow">Operations</p><h2>Alert center</h2></div>
        <span className="table-count">{alerts.filter((item) => !(item.read || item.isRead || item.is_read)).length} unread</span>
      </div>
      {error && <p className="import-status" role="alert">{error}</p>}
      <div className="alert-list">
        {alerts.map((alert) => {
          const location = getRecordLocation(alert);
          const isRead = alert.read || alert.isRead || alert.is_read;
          return (
            <div className={`alert-item ${isRead ? "acknowledged" : ""}`} key={alert.id}>
              <CircleAlert size={17} />
              <div>
                <strong>{alert.type || alert.category || "Security alert"}</strong>
                <span>{alert.plateNumber || alert.plate_number || "Vehicle"} · {alert.message || alert.description || "Review this security alert."}</span>
                {location && <small className="alert-location">{location.label}: {upper(location.value)} · Security Alerts</small>}
              </div>
              <small>{clock(alert.timestamp || alert.created_at)}</small>
              {!isRead && <button className="table-action" onClick={() => void acknowledge(alert.id)}>Acknowledge</button>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
function Placeholder({ page, vehicles, detections }) { return <section className="page-panel placeholder"><List size={26} /><h2>{page}</h2><p>{vehicles.length} vehicles and {detections.length} detections are available in the Supabase registry.</p></section>; }

function AccessManagerLegacy({ title, collection, createItem, vehicles }) {
  const isInvitation = title === "Invitations";
  const purposes = ["Guest Visit", "Family / Relative", "Friend", "Delivery", "Food Delivery", "Courier", "Maintenance", "Electrician", "Plumber", "Driver", "Domestic Service", "Contractor", "Employee", "Student", "Faculty", "Staff", "Event", "Medical", "Emergency", "Official Visit", "Other"];
  const [form, setForm] = useState({ plateNumber: "", ownerPlateNumber: vehicles[0]?.plateNumber || "", person: "", purpose: "Guest Visit", customPurpose: "", validFrom: "", validUntil: "", duration: "60", startAt: "", endAt: "", destination: "", notes: "" });
  const [customerQuery, setCustomerQuery] = useState("");
  const [customer, setCustomer] = useState(null);
  const [items, setItems] = useState(() => getCollection(collection));
  const [loader, setLoader] = useState(false);
  const [status, setStatus] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { let mounted = true; (async () => { setLoader(true); const data = await fetchCollectionFromAPI(collection); if (mounted) { setItems(data); setLoader(false); } })(); return () => { mounted = false; }; }, [collection, refresh]);
  useEffect(() => { if (isInvitation && customer) setForm((current) => ({ ...current, ownerPlateNumber: customer.plateNumber })); }, [customer, isInvitation]);
  const save = async (event) => {
    event.preventDefault();
    if (!form.person || (form.purpose === "Other" && !form.customPurpose)) { setStatus("Visitor / person name" + (form.purpose === "Other" ? " and a purpose description" : "") + " are required"); return; }
    if (isInvitation && (!form.startAt || !form.endAt || new Date(form.endAt) <= new Date(form.startAt))) { setStatus("Invitation requires a valid start and end time"); return; }
    if (!isInvitation && (!form.validFrom || !form.validUntil)) { setStatus("Permission requires a validity window"); return; }
    setLoader(true); setStatus("");
    await createItem({ ...form, purpose: form.purpose === "Other" ? form.customPurpose : form.purpose, purposeDescription: form.purpose === "Other" ? form.customPurpose : "", reason: form.purpose === "Other" ? form.customPurpose : form.purpose, ownerPlateNumber: form.ownerPlateNumber || form.plateNumber, ownerId: customer?.customer_id || customer?.customerId || null, ownerHouseNo: customer?.houseNo || customer?.siteNo || "", status: "ACTIVE", source: "REAL" });
    setRefresh((value) => value + 1);
    setStatus(isInvitation ? "Invitation created in the live registry." : "Permission granted in the live registry.");
  };
  const updateStart = (startAt, duration = form.duration) => setForm({ ...form, startAt, endAt: startAt && Number(duration) > 0 ? toDateTimeLocal(new Date(new Date(startAt).getTime() + Number(duration) * 60000)) : form.endAt });
  const customerMatches = customerQuery.length > 1 ? vehicles.filter((vehicle) => [vehicle.ownerName, vehicle.ownerPhone, vehicle.customerCode, vehicle.houseNo, vehicle.plateNumber, vehicle.ownerEmail].some((value) => String(value || "").toLowerCase().includes(customerQuery.toLowerCase()))).slice(0, 6) : [];
  return <section className="page-panel invite-page"><p className="eyebrow">Access control · Supabase registry</p><h2>{title}</h2>{status && <p className="import-status">{status}</p>}<form className="inline-form" onSubmit={save}>{isInvitation && <div className="resident-picker"><input placeholder="Customer: name, site, or vehicle" value={customerQuery} onChange={(event) => { setCustomerQuery(event.target.value); setCustomer(null); }} />{customerMatches.length > 0 && <div className="suggestion-menu">{customerMatches.map((vehicle) => <button type="button" key={vehicle.id} onClick={() => { setCustomer(vehicle); setCustomerQuery(`${vehicle.ownerName} · ${vehicle.houseNo || vehicle.plateNumber}`); setForm((current) => ({ ...current, plateNumber: vehicle.plateNumber })); }}>{vehicle.ownerName}<small>{vehicle.houseNo || "Site not set"} · {vehicle.plateNumber}</small></button>)}</div>}</div>}<select value={form.plateNumber} onChange={(event) => setForm({ ...form, plateNumber: event.target.value })}>{vehicles.map((vehicle) => <option key={vehicle.id}>{vehicle.plateNumber}</option>)}</select><input placeholder={isInvitation ? "Visitor name" : "Person / holder name"} value={form.person} onChange={(event) => setForm({ ...form, person: event.target.value })} required /><Select name="purpose" value={form.purpose} onChange={(event) => setForm({ ...form, purpose: event.target.value })} values={purposes} label="Purpose" />{form.purpose === "Other" && <input placeholder="Describe the purpose (required)" value={form.customPurpose} onChange={(event) => setForm({ ...form, customPurpose: event.target.value })} required />}{isInvitation ? <><input placeholder="Destination / unit" value={form.destination} onChange={(event) => setForm({ ...form, destination: event.target.value })} /><Select name="duration" value={form.duration} onChange={(event) => { const duration = event.target.value; setForm({ ...form, duration, endAt: form.startAt && Number(duration) > 0 ? toDateTimeLocal(new Date(new Date(form.startAt).getTime() + Number(duration) * 60000)) : "" }); }} values={durationOptions.map(([value, label]) => `${value}|${label}`)} label="Duration" /><input type="datetime-local" value={form.startAt} onChange={(event) => updateStart(event.target.value)} required /><input type="datetime-local" value={form.endAt} onChange={(event) => setForm({ ...form, endAt: event.target.value })} required /><input placeholder="Notes (optional)" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></> : <><input type="datetime-local" value={form.validFrom} onChange={(event) => setForm({ ...form, validFrom: event.target.value })} required /><input type="datetime-local" value={form.validUntil} onChange={(event) => setForm({ ...form, validUntil: event.target.value })} required /></>}<button type="submit" disabled={loader}>{loader ? "Syncing..." : `Create ${title.slice(0, -1)}`}</button></form><div className="table-wrap"><table><thead><tr>{isInvitation ? <><th>Plate</th><th>Visitor</th><th>Purpose</th><th>Start</th><th>End</th><th>Duration</th><th>Invited by</th><th>Status</th></> : <><th>Plate</th><th>Person</th><th>Purpose</th><th>Valid from</th><th>Valid until</th><th>Status</th></>}</tr></thead><tbody>{items.map((item) => <tr key={item.id}><td className="plate">{item.plateNumber || item.plate_number}</td>{isInvitation ? <><td>{item.visitorName || item.person || "—"}</td><td>{item.purpose || "—"}</td><td>{item.startAt || item.start_at ? new Date(item.startAt || item.start_at).toLocaleString() : "—"}</td><td>{item.endAt || item.end_at ? new Date(item.endAt || item.end_at).toLocaleString() : "—"}</td><td>{item.duration ? `${item.duration} min` : "—"}</td><td>{item.invitedBy || item.invited_by_role || "—"}</td></> : <><td>{item.person || "—"}</td><td>{item.purpose || "—"}</td><td>{item.validFrom || item.valid_from ? new Date(item.validFrom || item.valid_from).toLocaleString() : "—"}</td><td>{item.validUntil || item.valid_until ? new Date(item.validUntil || item.valid_until).toLocaleString() : "—"}</td></>}<td><span className={`badge ${cls(item.status)}`}>{item.status}</span></td></tr>)}</tbody></table>{!items.length && <div className="empty">No {title.toLowerCase()} in the registry yet. Create one above.</div>}</div></section>;
}
function AccessManager({ title, collection, createItem, vehicles }) {
  const isInvitation = title === "Invitations";
  const purposes = ["Guest Visit", "Family / Relative", "Friend", "Delivery", "Food Delivery", "Courier", "Maintenance", "Electrician", "Plumber", "Driver", "Domestic Service", "Contractor", "Employee", "Student", "Faculty", "Staff", "Event", "Medical", "Emergency", "Official Visit", "Other"];
  const [form, setForm] = useState({ plateNumber: "", ownerPlateNumber: vehicles[0]?.plateNumber || "", person: "", purpose: "Guest Visit", customPurpose: "", duration: "60", startAt: "", endAt: "", validFrom: "", validUntil: "", destination: "", notes: "" });
  const [customerQuery, setCustomerQuery] = useState("");
  const [customer, setCustomer] = useState(null);
  const [items, setItems] = useState(() => getCollection(collection));
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const refresh = async () => { setLoading(true); const data = await fetchCollectionFromAPI(collection); setItems(data); setLoading(false); };
  useEffect(() => { refresh(); }, [collection]);
  const matches = customerQuery.length > 1 ? vehicles.filter((vehicle) => [vehicle.ownerName, vehicle.ownerPhone, vehicle.customerCode, vehicle.houseNo, vehicle.plateNumber, vehicle.ownerEmail].some((value) => String(value || "").toLowerCase().includes(customerQuery.toLowerCase()))).slice(0, 6) : [];
  const submit = async (event) => {
    event.preventDefault();
    if (!form.plateNumber || !form.person || !form.purpose) return setStatus("Visitor plate, visitor name, and purpose are required.");
    if (isInvitation && (!form.startAt || !form.endAt || new Date(form.endAt) <= new Date(form.startAt))) return setStatus("Invitation start and end times are required.");
    if (!isInvitation && !form.validFrom) return setStatus("Choose the date this permission becomes valid.");
    setLoading(true);
    try {
      await createItem({ ...form, plateNumber: normalizePlate(form.plateNumber), ownerPlateNumber: normalizePlate(form.ownerPlateNumber || form.plateNumber), ownerId: customer?.customer_id || customer?.customerId || null, person: form.person.trim(), purpose: form.purpose === "Other" && form.customPurpose.trim() ? form.customPurpose.trim() : form.purpose, purposeDescription: form.purpose === "Other" ? form.customPurpose.trim() : "", ownerHouseNo: customer?.houseNo || "", status: "ACTIVE", source: "REAL" });
      setStatus(`${title.slice(0, -1)} created in the live registry.`);
      setForm({ plateNumber: "", ownerPlateNumber: customer?.plateNumber || vehicles[0]?.plateNumber || "", person: "", purpose: "Guest Visit", customPurpose: "", duration: "60", startAt: "", endAt: "", validFrom: "", validUntil: "", destination: "", notes: "" });
      await refresh();
    } catch (error) { setStatus(error.message || "Could not save to the live registry."); setLoading(false); }
  };
  return <section className="page-panel invite-page"><p className="eyebrow">Access control · Supabase registry</p><h2>{title}</h2>{status && <p className="import-status">{status}</p>}<form className="form-grid" onSubmit={submit}>{isInvitation && <label>Resident or address<input value={customerQuery} onChange={(event) => { setCustomerQuery(event.target.value); setCustomer(null); }} placeholder="Search customer, site, or registered plate" />{matches.length > 0 && <div className="suggestion-menu">{matches.map((vehicle) => <button type="button" key={vehicle.id} onClick={() => { setCustomer(vehicle); setCustomerQuery(`${vehicle.ownerName} · ${vehicle.houseNo || vehicle.plateNumber}`); setForm((current) => ({ ...current, ownerPlateNumber: vehicle.plateNumber })); }}>{vehicle.ownerName}<small>{vehicle.houseNo || "Site not set"} · {vehicle.plateNumber}</small></button>)}</div>}</label>}<label>{isInvitation ? "Visitor vehicle number" : "Vehicle number"}<input value={form.plateNumber} onChange={(event) => setForm({ ...form, plateNumber: normalizePlate(event.target.value) })} placeholder="AP28XY4567" required />{isInvitation && <small className="muted-sm">Unknown vehicles are authorized only inside this invitation window.</small>}</label>{isInvitation && <label>Resident vehicle / address reference<input value={form.ownerPlateNumber} onChange={(event) => setForm({ ...form, ownerPlateNumber: normalizePlate(event.target.value) })} placeholder="Registered resident plate" required /></label>}<label>{isInvitation ? "Visitor name" : "Person / holder name"}<input value={form.person} onChange={(event) => setForm({ ...form, person: event.target.value })} required /></label><Select name="purpose" value={form.purpose} onChange={(event) => setForm({ ...form, purpose: event.target.value })} values={purposes} label="Purpose" />{form.purpose === "Other" && <label>Optional type<input value={form.customPurpose} onChange={(event) => setForm({ ...form, customPurpose: event.target.value })} placeholder="Describe the purpose (optional)" /></label>}{isInvitation ? <><label>Start<input type="datetime-local" value={form.startAt} onChange={(event) => setForm({ ...form, startAt: event.target.value })} required /></label><label>End<input type="datetime-local" value={form.endAt} onChange={(event) => setForm({ ...form, endAt: event.target.value })} required /></label><label>Destination<input value={form.destination} onChange={(event) => setForm({ ...form, destination: event.target.value })} required /></label></> : <label>Valid from<input type="datetime-local" value={form.validFrom} onChange={(event) => setForm({ ...form, validFrom: event.target.value })} required /></label>}<label>Notes<input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label><button type="submit" disabled={loading}>{loading ? "Saving..." : `Create ${isInvitation ? "Invitation" : "Permission"}`}</button></form><div className="table-wrap"><table><thead><tr><th>Plate</th><th>Person</th><th>Purpose</th><th>Start</th><th>End</th><th>Status</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td className="plate">{item.plateNumber || item.plate_number}</td><td>{item.visitorName || item.person || "-"}</td><td>{item.purpose || "-"}</td><td>{item.startAt || item.start_at ? new Date(item.startAt || item.start_at).toLocaleString() : "-"}</td><td>{item.endAt || item.end_at ? new Date(item.endAt || item.end_at).toLocaleString() : "-"}</td><td><span className={`badge ${cls(item.status)}`}>{item.status}</span></td></tr>)}</tbody></table>{!items.length && <div className="empty">No {title.toLowerCase()} in the registry yet.</div>}</div></section>;
}

function History({ visits, vehicles }) { return <section className="page-panel"><p className="eyebrow">Entry and exit records</p><h2>Complete visit history</h2><EventTable detections={visits.map((visit) => ({ ...visit, vehicleType: vehicles.find((v) => v.plateNumber === visit.plateNumber)?.vehicleType || "Unknown", ocrConfidence: 0, timestamp: visit.entryTime }))} /></section>; }

function Profile({ plate, vehicles, detections, nav }) {
  const vehicle = vehicles.find((item) => item.plateNumber === plate);
  const visits = getCollection("visits").filter((item) => item.plateNumber === plate);
  const vehicleDetections = getVehicleDetections(plate);
  const durations = visits.map((item) => Number(item.durationMinutes || 0)).filter(Boolean);
  const average = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0;
  const longest = durations.length ? Math.max(...durations) : 0;
  const shortest = durations.length ? Math.min(...durations.filter(Boolean)) : 0;
  const allInvitations = getCollection("invitations").filter((item) => normalizePlate(item.plateNumber) === normalizePlate(plate));
  const activeInvitations = allInvitations.filter((item) => item.status === "ACTIVE");
  const expiredInvitations = allInvitations.filter((item) => item.status === "EXPIRED");
  const cancelledInvitations = allInvitations.filter((item) => item.status === "CANCELLED" || item.status === "BLOCKED");
  const authorizedAttempts = vehicleDetections.filter((item) => ["AUTHORIZED", "TEMPORARY"].includes(item.status) || item.decision === "AUTHORIZED").length;
  const unauthorizedAttempts = vehicleDetections.filter((item) => ["UNAUTHORIZED", "BLOCKED", "EXPIRED", "UNREGISTERED"].includes(item.status) || item.decision === "UNAUTHORIZED").length;
  const uncertainAttempts = vehicleDetections.filter((item) => ["OCR_FAILED", "OCR_UNCERTAIN", "INVALID_PLATE", "UNKNOWN"].includes(item.status)).length;
  const exportData = () => downloadCsv(`${plate}-profile.csv`, [{ plateNumber: vehicle.plateNumber, vehicleCode: vehicle.vehicleCode || vehicle.vehicle_code, vehicleType: vehicle.vehicleType, make: vehicle.make, model: vehicle.model, color: vehicle.color, ownerName: vehicle.ownerName, ownerPhone: vehicle.ownerPhone, customerCode: vehicle.customerCode, totalVisits: visits.length, authorizedAttempts, unauthorizedAttempts }]);
  if (!vehicle) return <Placeholder page="Vehicle profile not found" vehicles={vehicles} detections={detections} />;
  return <section className="page-panel profile">
    <div className="profile-head">
      <div><p className="eyebrow">Vehicle profile · {vehicle.source || "REAL"}</p><h2>{vehicle.plateNumber}</h2><span className={`badge ${cls(vehicle.status)}`}>{vehicle.status}</span></div>
      <div className="actions"><button onClick={() => nav("Vehicles")}>Back to vehicles</button><button onClick={exportData}>Export CSV</button></div>
    </div>
    <div className="profile-grid">
      <Info title="Identity" values={[["Vehicle ID", vehicle.vehicleCode || vehicle.vehicle_code || "-"], ["Plate number", vehicle.plateNumber], ["Customer ID", vehicle.customerCode || vehicle.customer_code || "-"], ["Owner / customer", vehicle.ownerName], ["Destination / unit", vehicle.houseNo || vehicle.house_no || "-"]]} />
      <Info title="Vehicle" values={[["Type", vehicle.vehicleType], ["Make", vehicle.make || "-"], ["Model", vehicle.model || "-"], ["Color", vehicle.color || "-"], ["Purpose", vehicle.purpose || "-"]]} />
      <Info title="Driver" values={[["Driver name", vehicle.driverName || "-"], ["Driver phone", vehicle.driverPhone || "-"], ["Owner phone", vehicle.ownerPhone || "-"], ["Email", vehicle.ownerEmail || "-"]]} />
      <Info title="Access" values={[["Registration", vehicle.status || "-"], ["Access type", vehicle.accessType || "-"], ["Permission", vehicle.permissionStatus || (vehicle.status === "AUTHORIZED" ? "Valid" : vehicle.status)], ["Valid from", vehicle.validFrom ? new Date(vehicle.validFrom).toLocaleDateString() : "-"], ["Valid until", vehicle.validUntil ? new Date(vehicle.validUntil).toLocaleDateString() : "-"]]} />
      <Info title="Activity" values={[["Total visits", visits.length], ["Total detections", vehicleDetections.length], ["First seen", visits.at(-1)?.entryTime ? new Date(visits.at(-1).entryTime).toLocaleDateString() : "-"], ["Last seen", visits[0]?.entryTime ? new Date(visits[0].entryTime).toLocaleDateString() : "-"], ["Average stay", average ? `${Math.floor(average / 60)}h ${average % 60}m` : "-"], ["Longest stay", longest ? `${Math.floor(longest / 60)}h ${longest % 60}m` : "-"], ["Shortest stay", shortest ? `${shortest} min` : "-"]]} />
      <Info title="Authorization attempts" values={[["Authorized", authorizedAttempts], ["Unauthorized", unauthorizedAttempts], ["Uncertain / OCR failed", uncertainAttempts], ["Registered on", vehicle.created_at || vehicle.createdAt ? new Date(vehicle.created_at || vehicle.createdAt).toLocaleDateString() : "-"], ["Last updated", vehicle.updated_at || vehicle.updatedAt ? new Date(vehicle.updated_at || vehicle.updatedAt).toLocaleDateString() : "-"]]} />
    </div>
    {allInvitations.length > 0 && <div className="history-block"><div className="section-heading"><h2>Invitations</h2><span>{allInvitations.length} total · {activeInvitations.length} active</span></div><div className="table-wrap"><table><thead><tr><th>Visitor</th><th>Purpose</th><th>Start</th><th>End</th><th>Status</th><th>Invited by</th></tr></thead><tbody>{allInvitations.slice(0, 10).map((inv) => <tr key={inv.id}><td>{inv.person || "-"}</td><td>{inv.purpose || "-"}</td><td>{inv.startAt ? new Date(inv.startAt).toLocaleString() : "-"}</td><td>{inv.endAt ? new Date(inv.endAt).toLocaleString() : "-"}</td><td><span className={`badge ${cls(inv.status)}`}>{inv.status}</span></td><td>{inv.createdBy || "-"}</td></tr>)}</tbody></table></div></div>}
    <div className="history-block"><div className="section-heading"><h2>Visit history</h2><span>{visits.length} visits</span></div><div className="table-wrap"><table><thead><tr><th>Date</th><th>Entry</th><th>Exit</th><th>Duration</th><th>Status</th></tr></thead><tbody>{visits.slice(0, 15).map((visit) => <tr key={visit.id}><td>{visit.entryTime ? new Date(visit.entryTime).toLocaleDateString() : "-"}</td><td>{visit.entryTime ? clock(visit.entryTime) : "-"}</td><td>{visit.exitTime ? clock(visit.exitTime) : <span className="muted-sm">Inside</span>}</td><td>{visit.durationMinutes ? `${Math.floor(visit.durationMinutes / 60)}h ${visit.durationMinutes % 60}m` : "Open"}</td><td><span className={`badge ${cls(visit.status || visit.authorization_status)}`}>{visit.status || visit.authorization_status || "-"}</span></td></tr>)}</tbody></table>{!visits.length && <div className="empty">No visit history yet.</div>}</div></div>
    <div className="history-block"><div className="section-heading"><h2>Recent detections</h2><span>{vehicleDetections.length} total</span></div><EventTable detections={vehicleDetections.slice(0, 10)} /></div>
  </section>;
}
function Info({ title, values }) { return <div className="info-card"><p className="eyebrow">{title}</p>{values.map(([label, value]) => <div className="info-row" key={label}><span>{label}</span><strong>{value || "-"}</strong></div>)}</div>; }
function Analytics({ vehicles, visits, detections }) {
  const [range, setRange] = useState(14);
  const authorizedStates = ["AUTHORIZED", "TEMPORARY", "PERMISSION_VALID", "REGISTERED", "INVITATION_ACTIVE"];
  const unauthorizedStates = ["UNAUTHORIZED", "BLOCKED", "EXPIRED", "UNREGISTERED", "PERMISSION_BLOCKED", "PERMISSION_EXPIRED", "INVITATION_BLOCKED", "INVITATION_EXPIRED"];
  const isAuthorized = (item) => authorizedStates.includes(String(item.status || "").toUpperCase()) || item.decision === "AUTHORIZED";
  const isUnauthorized = (item) => unauthorizedStates.includes(String(item.status || "").toUpperCase()) || item.decision === "UNAUTHORIZED";
  const dayKey = (value) => {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };
  const now = new Date();
  const buckets = Array.from({ length: range }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (range - 1 - index));
    return {
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
      label: date.toLocaleDateString([], { month: "short", day: "numeric" }),
      authorized: 0,
      unauthorized: 0,
    };
  });
  const bucketByKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  detections.forEach((item) => {
    const bucket = bucketByKey.get(dayKey(item.timestamp || item.detected_at || item.detectedAt || item.created_at));
    if (!bucket) return;
    if (isAuthorized(item)) bucket.authorized += 1;
    else if (isUnauthorized(item)) bucket.unauthorized += 1;
  });
  const authorized = detections.filter(isAuthorized).length;
  const unauthorized = detections.filter(isUnauthorized).length;
  const pending = Math.max(0, detections.length - authorized - unauthorized);
  const total = Math.max(1, detections.length);
  const authorizationRate = Math.round((authorized / total) * 100);
  const avgStay = Math.round(visits.reduce((sum, item) => sum + Number(item.durationMinutes || item.duration_minutes || 0), 0) / Math.max(visits.length, 1));
  const donutA = (authorized / total) * 360;
  const donutB = donutA + (unauthorized / total) * 360;
  const peak = buckets.reduce((best, bucket) => {
    const value = bucket.authorized + bucket.unauthorized;
    return value > best.value ? { label: bucket.label, value } : best;
  }, { label: "—", value: 0 });
  const byType = vehicles.reduce((result, vehicle) => {
    const type = vehicle.vehicleType || "Unspecified";
    return { ...result, [type]: (result[type] || 0) + 1 };
  }, {});
  const typeRows = Object.entries(byType).sort((left, right) => right[1] - left[1]).slice(0, 7);
  const typeMax = Math.max(1, ...typeRows.map(([, value]) => value));

  const W = 720;
  const H = 240;
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const maxY = Math.max(1, ...buckets.map((bucket) => Math.max(bucket.authorized, bucket.unauthorized)));
  const pointX = (index) => padL + (buckets.length === 1 ? innerW / 2 : (index / (buckets.length - 1)) * innerW);
  const pointY = (value) => padT + innerH - (value / maxY) * innerH;
  const linePath = (key) => buckets.map((bucket, index) => `${index ? "L" : "M"}${pointX(index).toFixed(1)},${pointY(bucket[key]).toFixed(1)}`).join(" ");
  const areaPath = `${linePath("authorized")} L${pointX(buckets.length - 1).toFixed(1)},${(padT + innerH).toFixed(1)} L${pointX(0).toFixed(1)},${(padT + innerH).toFixed(1)} Z`;
  const labelStep = Math.max(1, Math.ceil(range / 7));
  const ticks = [0, 0.5, 1].map((fraction) => Math.round(maxY * fraction));

  return (
    <section className="page-panel analytics-page">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Live registry</p>
          <h2>Access analytics</h2>
          <small className="muted-sm">Updated {new Date().toLocaleString()}</small>
        </div>
        <div className="actions">
          {[7, 14, 30].map((value) => (
            <button key={value} type="button" className={`range-btn ${range === value ? "active" : ""}`} onClick={() => setRange(value)}>{value} days</button>
          ))}
          <button type="button" onClick={() => window.print()}>Print / PDF</button>
        </div>
      </div>

      <div className="analytics-kpis">
        <div className="analytics-kpi"><span>Detections</span><strong>{detections.length}</strong><small>last {range} days shown below</small></div>
        <div className="analytics-kpi"><span>Authorization rate</span><strong>{authorizationRate}%</strong><small>{authorized} authorized of {detections.length}</small></div>
        <div className="analytics-kpi"><span>Blocked attempts</span><strong>{unauthorized}</strong><small>{pending} unclassified</small></div>
        <div className="analytics-kpi"><span>Fleet size</span><strong>{vehicles.length}</strong><small>registered vehicles</small></div>
        <div className="analytics-kpi"><span>Average stay</span><strong>{avgStay ? `${Math.round(avgStay / 60)}h ${avgStay % 60}m` : "—"}</strong><small>{visits.length} visits recorded</small></div>
      </div>

      <div className="analytics-row">
        <div className="chart-card">
          <div className="chart-card-head"><h3>Access trend</h3><small>peak {peak.label} · {peak.value} events</small></div>
          <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Authorized and unauthorized events per day">
            {ticks.map((tick) => (
              <g key={`tick-${tick}`}>
                <line className="grid-line" x1={padL} x2={W - padR} y1={pointY(tick)} y2={pointY(tick)} />
                <text className="axis-label" x={padL - 8} y={pointY(tick) + 3} textAnchor="end">{tick}</text>
              </g>
            ))}
            <path className="area-a" d={areaPath} />
            <path className="line-a" d={linePath("authorized")} />
            <path className="line-b" d={linePath("unauthorized")} />
            {buckets.map((bucket, index) => (
              <g key={bucket.key}>
                {index % labelStep === 0 || index === buckets.length - 1 ? <text className="axis-label" x={pointX(index)} y={H - 8} textAnchor="middle">{bucket.label}</text> : null}
                <circle className="dot-a" cx={pointX(index)} cy={pointY(bucket.authorized)} r={2.6}><title>{`${bucket.label}: ${bucket.authorized} authorized`}</title></circle>
              </g>
            ))}
          </svg>
          <div className="chart-legend"><span><i className="solid" />Authorized</span><span><i className="dashed" />Blocked</span></div>
        </div>

        <div className="chart-card">
          <div className="chart-card-head"><h3>Decision mix</h3><small>{detections.length} events</small></div>
          <div className="donut-wrap">
            <div className="donut-chart" style={{ "--a": `${donutA}deg`, "--b": `${donutB}deg` }}>
              <div><strong>{detections.length}</strong><small>events</small></div>
            </div>
            <div className="analytics-legend">
              <span><span><i className="dot ok" />Authorized</span><b>{authorized}</b></span>
              <span><span><i className="dot bad" />Blocked</span><b>{unauthorized}</b></span>
              <span><span><i className="dot mid" />Unclassified</span><b>{pending}</b></span>
            </div>
          </div>
        </div>
      </div>

      <div className="chart-card">
        <div className="chart-card-head"><h3>Fleet by vehicle type</h3><small>{Object.keys(byType).length} types</small></div>
        {typeRows.length ? <div className="hbar-list">{typeRows.map(([label, value]) => (
          <div className="hbar-row" key={label}><span title={label}>{label}</span><i style={{ width: `${Math.max(3, (value / typeMax) * 100)}%` }} /><b>{value}</b></div>
        ))}</div> : <div className="empty">No registered vehicles yet.</div>}
      </div>
    </section>
  );
}

function AnalyticsLegacy({ vehicles, visits, detections }) { const byType = vehicles.reduce((result, vehicle) => { const type = vehicle.vehicleType || "Unknown"; return { ...result, [type]: (result[type] || 0) + 1 }; }, {}); const authorized = detections.filter((item) => ["AUTHORIZED", "TEMPORARY"].includes(item.status) || item.decision === "AUTHORIZED").length; const unauthorized = detections.filter((item) => ["UNAUTHORIZED", "BLOCKED", "EXPIRED", "UNREGISTERED"].includes(item.status) || item.decision === "UNAUTHORIZED").length; const pending = Math.max(0, detections.length - authorized - unauthorized); const total = Math.max(authorized + unauthorized + pending, 1); const angle = Math.round((authorized / total) * 360); return <section className="page-panel analytics-page"><div className="section-heading"><div><p className="eyebrow">From the Supabase vehicle registry</p><h2>Traffic patterns</h2><small className="muted-sm">Generated {new Date().toLocaleString()}</small></div><div className="actions"><button onClick={() => window.print()}>Print / PDF</button></div></div><div className="analytics-grid"><Info title="System totals" values={[["Vehicles", vehicles.length], ["Visits", visits.length], ["Detections", detections.length], ["Average stay", `${Math.round(visits.reduce((sum, item) => sum + Number(item.durationMinutes || 0), 0) / Math.max(visits.length, 1))} minutes`]]} /><Info title="Vehicle types" values={Object.entries(byType).slice(0, 8)} /><div className="info-card authorization-card"><p className="eyebrow">Authorization pattern</p><div className="donut" style={{ background: `conic-gradient(var(--green) 0deg ${angle}deg, var(--red) ${angle}deg ${angle + Math.round((unauthorized / total) * 360)}deg, var(--yellow) ${angle + Math.round((unauthorized / total) * 360)}deg 360deg)` }}><strong>{detections.length}</strong><small>events</small></div><div className="donut-legend"><span><i className="dot green" />Authorized {authorized}</span><span><i className="dot red" />Unauthorized {unauthorized}</span><span><i className="dot yellow" />Pending {pending}</span></div></div></div><div className="bar-chart">{Object.entries(byType).map(([label, value]) => <div className="bar-row" key={label}><span>{label}</span><i style={{ width: `${Math.min(value * 5, 100)}%` }} /><strong>{value}</strong></div>)}</div></section>; }
function ReportsLegacy({ vehicles, visits, detections }) {
  const [filter, setFilter] = useState({ from: "", to: "", type: "", status: "", purpose: "" });
  const inRange = (date) => { const value = String(date || "").slice(0, 10); return (!filter.from || value >= filter.from) && (!filter.to || value <= filter.to); };
  const filteredVisits = visits.filter((visit) => { const vehicle = vehicles.find((item) => item.plateNumber === visit.plateNumber); return inRange(visit.entryTime) && (!filter.type || (vehicle?.vehicleType || "Unknown") === filter.type) && (!filter.status || visit.status === filter.status) && (!filter.purpose || visit.purpose === filter.purpose); });
  const filteredDetections = detections.filter((event) => { const vehicle = vehicles.find((item) => item.plateNumber === event.plateNumber); return inRange(event.timestamp) && (!filter.type || (vehicle?.vehicleType || event.vehicleType || "Unknown") === filter.type) && (!filter.status || event.status === filter.status); });
  const authorizedCount = filteredDetections.filter((d) => ["AUTHORIZED", "TEMPORARY"].includes(d.status) || d.decision === "AUTHORIZED").length;
  const unauthorizedCount = filteredDetections.filter((d) => ["UNAUTHORIZED", "BLOCKED", "EXPIRED", "UNREGISTERED"].includes(d.status) || d.decision === "UNAUTHORIZED").length;
  const uncertainCount = filteredDetections.filter((d) => ["OCR_FAILED", "OCR_UNCERTAIN", "INVALID_PLATE", "UNKNOWN"].includes(d.status)).length;
  const exportReport = () => downloadCsv("filtered-report.csv", filteredVisits.map((visit) => { const vehicle = vehicles.find((item) => item.plateNumber === visit.plateNumber); return { plate: visit.plateNumber, owner: vehicle?.ownerName || "Unknown", vehicleType: vehicle?.vehicleType || "Unknown", customerCode: vehicle?.customerCode || "", purpose: visit.purpose || "", entryTime: visit.entryTime, exitTime: visit.exitTime || "", duration: visit.durationMinutes || "", status: visit.status }; }));
  const types = [...new Set(vehicles.map((item) => item.vehicleType || "Unknown"))];
  const statuses = [...new Set([...visits, ...detections].map((item) => item.status).filter(Boolean))];
  return <section className="page-panel reports-page"><p className="eyebrow">Reports</p><h2>Filtered visit report</h2><div className="filter-grid"><label>From<input type="date" value={filter.from} onChange={(event) => setFilter({ ...filter, from: event.target.value })} /></label><label>To<input type="date" value={filter.to} onChange={(event) => setFilter({ ...filter, to: event.target.value })} /></label><label>Vehicle type<select value={filter.type} onChange={(event) => setFilter({ ...filter, type: event.target.value })}><option value="">All types</option>{types.map((type) => <option key={type} value={type}>{type}</option>)}</select></label><label>Status<select value={filter.status} onChange={(event) => setFilter({ ...filter, status: event.target.value })}><option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label></div><div className="report-summary" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 10, marginTop: 16 }}><div className="info-card" style={{ padding: 14 }}><p className="eyebrow">Visits</p><strong style={{ fontSize: 22, fontFamily: "var(--font-mono)" }}>{filteredVisits.length}</strong></div><div className="info-card" style={{ padding: 14 }}><p className="eyebrow">Authorized</p><strong style={{ fontSize: 22, fontFamily: "var(--font-mono)", color: "var(--green)" }}>{authorizedCount}</strong></div><div className="info-card" style={{ padding: 14 }}><p className="eyebrow">Unauthorized</p><strong style={{ fontSize: 22, fontFamily: "var(--font-mono)", color: "var(--red)" }}>{unauthorizedCount}</strong></div><div className="info-card" style={{ padding: 14 }}><p className="eyebrow">Uncertain</p><strong style={{ fontSize: 22, fontFamily: "var(--font-mono)", color: "var(--amber)" }}>{uncertainCount}</strong></div><div className="info-card" style={{ padding: 14 }}><p className="eyebrow">Detections</p><strong style={{ fontSize: 22, fontFamily: "var(--font-mono)" }}>{filteredDetections.length}</strong></div></div><div className="form-footer"><span>{filteredVisits.length} filtered visit records</span><div className="actions"><button onClick={exportReport}>Export CSV</button><button onClick={() => window.print()}>Print / PDF</button></div></div>{filteredVisits.length ? <div className="table-wrap"><table><thead><tr><th>Plate</th><th>Owner</th><th>Type</th><th>Customer</th><th>Entry</th><th>Exit</th><th>Duration</th><th>Status</th></tr></thead><tbody>{filteredVisits.map((visit) => { const vehicle = vehicles.find((item) => item.plateNumber === visit.plateNumber); return <tr key={visit.id}><td className="plate">{visit.plateNumber}</td><td>{vehicle?.ownerName || "Unknown"}</td><td>{vehicle?.vehicleType || "Unknown"}</td><td>{vehicle?.customerCode || "-"}</td><td>{visit.entryTime ? new Date(visit.entryTime).toLocaleString() : "-"}</td><td>{visit.exitTime ? new Date(visit.exitTime).toLocaleString() : "Inside"}</td><td>{visit.durationMinutes ? `${visit.durationMinutes} min` : "-"}</td><td><span className={`badge ${cls(visit.status)}`}>{visit.status}</span></td></tr>; })}</tbody></table></div> : <div className="empty">No records match the current filters.</div>}</section>;
}
function Reports({ vehicles, visits }) {
  const [filter, setFilter] = useState({ from: "", to: "", type: "" });
  const filtered = visits.filter((visit) => { const row = visitRow(visit, vehicles); const day = String(row.entry || "").slice(0, 10); return (!filter.from || day >= filter.from) && (!filter.to || day <= filter.to) && (!filter.type || row.vehicleType === filter.type); });
  const types = [...new Set(vehicles.map((vehicle) => vehicle.vehicleType || "Unknown"))];
  return <section className="page-panel reports-page"><div className="section-heading"><div><p className="eyebrow">Live report workspace</p><h2>Vehicle and visit report</h2></div><span className="table-count">{filtered.length} filtered visits</span></div><div className="filter-grid"><label>From<input type="date" value={filter.from} onChange={(event) => setFilter({ ...filter, from: event.target.value })} /></label><label>To<input type="date" value={filter.to} onChange={(event) => setFilter({ ...filter, to: event.target.value })} /></label><label>Vehicle type<select value={filter.type} onChange={(event) => setFilter({ ...filter, type: event.target.value })}><option value="">All types</option>{types.map((type) => <option key={type} value={type}>{type}</option>)}</select></label></div><VehicleVisitTable visits={filtered} vehicles={vehicles} title="Filtered vehicle activity" /></section>;
}
function Diagnostics({ cameraOn, toggleCamera, aiOnline }) { return <section className="page-panel"><p className="eyebrow">System diagnostics</p><h2>Input health</h2><div className="diagnostic-grid"><Info title="Camera" values={[["Status", cameraOn ? "ON" : "OFF"], ["Source", "Browser webcam (getUserMedia)"], ["Facing", "User (front-facing)"]]} /><Info title="AI Engine" values={[["Status", aiOnline ? "Online" : "Offline"], ["Endpoint", aiUrl], ["Pipeline", "YOLO > Plate Detection > EasyOCR > Validation"], ["Model", "yolo11n.pt (vehicle) + trained plate detector"]]} /><Info title="Backend" values={[["API", "http://localhost:4000"], ["Database", "Supabase PostgreSQL"], ["WebSocket", "Real-time event streaming"], ["Auth", "Supabase Auth + JWT"]]} /><Info title="System" values={[["Mode", cameraOn ? "Live capture" : "Idle"], ["AI processing", aiOnline ? "Active" : "Waiting for Python AI service"], ["Frame interval", "1.5 seconds"], ["Frame format", "JPEG base64"]]} /></div><button onClick={toggleCamera}>{cameraOn ? "Turn camera off" : "Turn camera on"}</button><p className="muted-note">Camera status reflects actual browser webcam state. AI engine status reflects actual Python service connectivity. Nothing is simulated or faked.</p></section>; }
function downloadCsv(name, rows) { const headers = Object.keys(rows[0] || { result: "No records" }); const csv = [headers.join(","), ...rows.map((row) => headers.map((header) => JSON.stringify(row[header] ?? "")).join(","))].join("\n"); const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = name; link.click(); URL.revokeObjectURL(link.href); }
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === "\"") { if (text[i + 1] === "\"") { field += "\""; i += 1; } else quoted = false; }
      else field += char;
    } else if (char === "\"") quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") { rows.push(row); row = []; }
    } else field += char;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows[0].map((header) => header.trim());
  return rows.slice(1).map((cells) => headers.reduce((object, header, index) => { if (header) object[header] = (cells[index] || "").trim(); return object; }, {}));
}

const vehicleMarks = [["SEDAN", CarFront], ["SUV", Car], ["MOTORCYCLE", Bike], ["COMMERCIAL", Truck], ["LOGISTICS", Truck], ["EMERGENCY", Gauge], ["EV CAR", CarFront]];

function LogoMark({ theme = "customer", size = 48 }) {
  const [index, setIndex] = useState(0);
  const prefersReduced = useReducedMotion();
  useEffect(() => {
    if (prefersReduced) return undefined;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % vehicleMarks.length), 1600);
    return () => window.clearInterval(timer);
  }, [prefersReduced]);
  const VehicleIcon = vehicleMarks[index][1];
  return (
    <span className={`logo-mark ${theme}`} style={{ width: size, height: size }} aria-label="NexPlate logo">
      <span className="logo-vehicle">
        <VehicleIcon size={Math.round(size * 0.88)} strokeWidth={2.4} />
      </span>
    </span>
  );
}

function VehicleRotator() {
  const [index, setIndex] = useState(0);
  const prefersReduced = useReducedMotion();
  useEffect(() => {
    if (prefersReduced) return undefined;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % vehicleMarks.length), 1800);
    return () => window.clearInterval(timer);
  }, [prefersReduced]);
  const [label, Icon] = vehicleMarks[index];
  return <div className="gate-sequence"><AnimatePresence mode="popLayout"><motion.div key={label} className="gate-slide" initial={prefersReduced ? false : { x: 90, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={prefersReduced ? undefined : { x: -90, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}><Icon size={76} strokeWidth={1.4} /><span>{label}</span></motion.div></AnimatePresence></div>;
}

function Scramble({ text, delay = 0, duration = 1, className = "" }) {
  const prefersReduced = useReducedMotion();
  const [value, setValue] = useState("");
  useEffect(() => {
    if (prefersReduced) { setValue(text); return undefined; }
    let timer = 0;
    let handle = 0;
    let frame = 0;
    const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@";
    timer = window.setTimeout(() => {
      const rate = Math.max(2, Math.round((duration * 1000) / 16 / Math.max(text.length, 1)));
      const tick = () => {
        frame += 1;
        const shown = Math.min(text.length, Math.floor(frame / rate));
        setValue(text.split("").map((char, index) => (index < shown || char === " " ? char : glyphs[(Math.random() * glyphs.length) | 0])).join(""));
        if (shown < text.length) { handle = requestAnimationFrame(tick); } else { setValue(text); }
      };
      handle = requestAnimationFrame(tick);
    }, delay);
    return () => { window.clearTimeout(timer); cancelAnimationFrame(handle); };
  }, [text, delay, duration, prefersReduced]);
  return <span className={className}>{value}</span>;
}

function PlateTicker({ plates }) {
  const items = plates.length ? plates : ["AWAITING LIVE SIGNAL"];
  return <div className="plate-ticker" aria-hidden="true"><div className="plate-ticker-track">{items.map((plate, index) => <span className="tick-chip" key={index}>{plate}</span>)}</div></div>;
}

const root = import.meta.hot?.data?.root || createRoot(document.getElementById("root"));
root.render(<App />);
if (import.meta.hot) import.meta.hot.data.root = root;
