import { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './store.jsx';
import Landing, { Logo } from './pages/Landing.jsx';
import BorrowerView from './pages/Borrower.jsx';
import OfficerView from './pages/Officer.jsx';
import AdminView from './pages/Admin.jsx';
import NewApplicantView from './pages/NewApplicant.jsx';

function useHash() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  useEffect(() => {
    const on = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHash();
  return (
    <StoreProvider>
      {hash.startsWith('#/app') ? (
        <DemoApp />
      ) : (
        <Landing
          go={() => {
            window.location.hash = '#/app';
            window.scrollTo(0, 0);
          }}
        />
      )}
    </StoreProvider>
  );
}

const ROLES = [
  { id: 'borrower', label: 'Borrower' },
  { id: 'newapp', label: 'New applicant' },
  { id: 'officer', label: 'Field officer' },
  { id: 'admin', label: 'NGO admin' },
];

function DemoApp() {
  const { state, dispatch } = useStore();
  const [role, setRole] = useState('borrower');
  const [borrowerId, setBorrowerId] = useState('b-rahima');
  const [officerId, setOfficerId] = useState('u-off-1');
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <Logo /> MicroTrust <span>AI</span>
        </a>
        <div className="seg roles" role="tablist" aria-label="Choose a role">
          {ROLES.map((r) => (
            <button key={r.id} className={role === r.id ? 'on' : ''} onClick={() => setRole(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
        <div className="top-right">
          {role === 'officer' && (
            <select value={officerId} onChange={(e) => setOfficerId(e.target.value)} aria-label="Field officer">
              {state.users
                .filter((u) => u.role === 'officer')
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.branch})
                  </option>
                ))}
            </select>
          )}
          {role === 'admin' && <span className="small muted">Farhana Islam · head office</span>}
          {confirmReset ? (
            <span className="row">
              <button
                className="btn danger small"
                onClick={() => {
                  dispatch({ type: 'RESET' });
                  setBorrowerId('b-rahima');
                  setConfirmReset(false);
                }}
              >
                Reset all demo data
              </button>
              <button className="btn ghost small" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </span>
          ) : (
            <button className="btn ghost small" onClick={() => setConfirmReset(true)}>
              Reset demo
            </button>
          )}
        </div>
      </header>
      <main className="main">
        {role === 'borrower' && <BorrowerView borrowerId={borrowerId} setBorrowerId={setBorrowerId} />}
        {role === 'officer' && <OfficerView officerId={officerId} key={officerId} />}
        {role === 'admin' && <AdminView />}
        {role === 'newapp' && <NewApplicantView />}
      </main>
    </div>
  );
}
