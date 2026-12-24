import { StoreProvider, useStore } from './store.jsx';
import { useHashRoute } from './router.jsx';
import { Link } from './router.jsx';
import { Button, Page } from './ui.jsx';
import Sidebar from './components/Sidebar.jsx';
import Goals from './screens/Goals.jsx';
import Home from './screens/Home.jsx';
import DayView from './screens/DayView.jsx';
import Stats from './screens/Stats.jsx';
import CycleReport from './screens/CycleReport.jsx';
import MonthReport from './screens/MonthReport.jsx';
import Monthly from './screens/Monthly.jsx';
import Exam from './screens/Exam.jsx';
import Settings from './screens/Settings.jsx';
import Plan from './screens/Plan.jsx';
import { isValidKey } from './lib/time.js';

function Toast() {
  const { toast, dismissToast } = useStore();
  if (!toast) return <div className="toast-region" aria-live="polite" />;
  const err = toast.kind === 'error';
  return (
    <div className="toast-region" aria-live={err ? 'assertive' : 'polite'}>
      <div key={toast.id} className={`toast${err ? ' toast-error' : ''}`} role={err ? 'alert' : 'status'}>
        <span>{toast.text}</span>
        {err && <button className="toast-close" onClick={dismissToast}>Dismiss</button>}
      </div>
    </div>
  );
}

function Routes() {
  const { status, error, boot, today, derived } = useStore();
  const route = useHashRoute();
  if (status === 'loading') return <main className="page"><p className="subtitle">Opening your study log…</p></main>;
  if (status === 'error') {
    return (
      <Page title="Can’t open saved data">
        <p>The app couldn’t open its local database, so it hasn’t shown or changed anything.</p>
        <p className="hint">{error?.message}</p>
        <p>Private browsing or blocked site data can cause this. Your data has not been touched.</p>
        <Button variant="primary" onClick={boot}>Try again</Button>
      </Page>
    );
  }
  const [name, arg] = route.split('/');
  switch (name) {
    case 'goals': return <Goals key="g" view="active" />;
    case 'plans': return <Goals key="g" view="active" />;
    case 'achievements': return <Goals key="a" view="completed" id={arg} />;
    case 'plan': return isValidKey(arg) && arg >= today ? <Plan key={arg} day={arg} /> : <Home />;
    case 'end': return isValidKey(arg) && arg <= today && derived.daysMap.get(arg)?.status !== 'completed' && !derived.active ? <Plan key={`e${arg}`} closing={arg} /> : <Home />;
    case 'history': return <DayView key={today} dayKey={today} />;
    case 'day': return isValidKey(arg) && arg <= today ? <DayView key={arg} dayKey={arg} /> : <Home />;
    case 'stats': return <Stats />;
    case 'cycle': return <CycleReport id={arg} />;
    case 'month': return <MonthReport monthKey={arg} />;
    case 'monthly': return <Monthly />;
    case 'exam': return <Exam />;
    case 'settings': return <Settings />;
    default: return <Home />;
  }
}

const TABS = [[['stats', 'Overview'], ['monthly', 'Monthly']]];

function Shell() {
  const { derived } = useStore();
  const route = useHashRoute();
  return (
    <div className="app">
      <Sidebar route={route} />
      <div className="content">
        {TABS.filter((t) => t.some(([id]) => id === route)).map((t) => (
          <nav className="tabs" aria-label="Views" key={t[0][0]}>{t.map(([id, label]) => <Link key={id} to={id} aria-current={id === route ? 'page' : undefined}>{label}</Link>)}</nav>
        ))}
        {derived?.active && !['', 'home'].includes(route) && <Link className="running" to="">Session in progress</Link>}
        <Routes />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <a className="skip" href="#main">Skip to content</a>
      <Shell />
      <Toast />
    </StoreProvider>
  );
}
