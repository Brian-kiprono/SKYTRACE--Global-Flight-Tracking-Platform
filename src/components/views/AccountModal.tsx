import { useState, type FormEvent } from 'react';
import { Bookmark, LogOut, MapPin, Plane, Trash2, UserCheck, X } from 'lucide-react';
import type { AuthenticatedUser } from '../../types/aviation';

interface AccountModalProps {
  user: AuthenticatedUser | null;
  authError: string | null;
  authLoading: boolean;
  storageMode: 'postgres' | 'dev-store';
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<boolean>;
  onRegister: (email: string, password: string, displayName: string) => Promise<boolean>;
  onLogout: () => Promise<void>;
  onRemoveWatchlist: (kind: 'flight' | 'airport' | 'aircraft', id: string) => void;
  onJumpAirport: (iata: string) => void;
  onJumpAircraft: (icao24: string) => void;
  onClearError: () => void;
}

export function AccountModal({
  user,
  authError,
  authLoading,
  storageMode,
  onClose,
  onLogin,
  onRegister,
  onLogout,
  onRemoveWatchlist,
  onJumpAirport,
  onJumpAircraft,
  onClearError,
}: AccountModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      await onLogin(email, password);
    } else {
      await onRegister(email, password, displayName);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="User account and saved watchlist"
      className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-[#0B111E] border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              {user ? 'Operator Account & Watchlist' : 'SKYTRACE Account Access'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {user
                ? `Signed in as ${user.email}`
                : 'Sign in or create an account to save flights, airports, and airframes'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="w-8 h-8 rounded-md border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {user ? (
            <div className="space-y-5">
              <div className="p-3.5 rounded-lg border border-slate-800 bg-[#070B12] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-300">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-semibold text-white">{user.displayName}</div>
                    <div className="text-slate-400 font-mono text-[11px]">{user.email}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="h-8 px-3 rounded border border-slate-700 hover:bg-slate-800 text-slate-200 inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-400">
                Account persistence:{' '}
                <span className="font-mono text-slate-300">
                  {storageMode === 'postgres'
                    ? 'PostgreSQL Database'
                    : 'Server-side local dev store'}
                </span>
              </div>

              {/* Saved Flights */}
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Bookmark className="w-3.5 h-3.5 text-amber-400" />
                  <span>Saved Flights ({user.watchlist.savedFlightIds.length})</span>
                </h3>
                {user.watchlist.savedFlightIds.length === 0 ? (
                  <p className="text-slate-500">No saved flights yet.</p>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#070B12]">
                    {user.watchlist.savedFlightIds.map((fid) => (
                      <div key={fid} className="px-3 py-2 flex items-center justify-between">
                        <span className="font-mono text-slate-200">{fid}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveWatchlist('flight', fid)}
                          aria-label={`Remove saved flight ${fid}`}
                          className="text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Favorite Airports */}
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sky-400" />
                  <span>Favorite Airports ({user.watchlist.favoriteAirports.length})</span>
                </h3>
                {user.watchlist.favoriteAirports.length === 0 ? (
                  <p className="text-slate-500">No favorite airports yet.</p>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#070B12]">
                    {user.watchlist.favoriteAirports.map((code) => (
                      <div key={code} className="px-3 py-2 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onJumpAirport(code)}
                          className="font-mono font-semibold text-sky-300 hover:underline"
                        >
                          {code}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveWatchlist('airport', code)}
                          aria-label={`Remove favorite airport ${code}`}
                          className="text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Favorite Aircraft */}
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Plane className="w-3.5 h-3.5 text-sky-400" />
                  <span>Watched Aircraft ({user.watchlist.favoriteAircraftIcao24.length})</span>
                </h3>
                {user.watchlist.favoriteAircraftIcao24.length === 0 ? (
                  <p className="text-slate-500">No watched aircraft yet.</p>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#070B12]">
                    {user.watchlist.favoriteAircraftIcao24.map((hex) => (
                      <div key={hex} className="px-3 py-2 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onJumpAircraft(hex)}
                          className="font-mono uppercase text-sky-300 hover:underline"
                        >
                          {hex}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveWatchlist('aircraft', hex)}
                          aria-label={`Remove watched aircraft ${hex}`}
                          className="text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 bg-[#070B12] border border-slate-800 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    onClearError();
                  }}
                  className={`py-1.5 rounded text-xs font-medium transition-colors ${
                    mode === 'login' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    onClearError();
                  }}
                  className={`py-1.5 rounded text-xs font-medium transition-colors ${
                    mode === 'register' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {authError && (
                <div className="p-2.5 rounded border border-rose-800/60 bg-rose-950/30 text-rose-200">
                  {authError}
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label className="block text-slate-300 mb-1">Display Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Amina Ochieng"
                    className="w-full h-9 px-3 rounded-md bg-[#070B12] border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-slate-300 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@example.com"
                  className="w-full h-9 px-3 rounded-md bg-[#070B12] border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-9 px-3 rounded-md bg-[#070B12] border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-9 rounded-md bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-semibold transition-colors"
              >
                {authLoading
                  ? 'Verifying...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create SKYTRACE Account'}
              </button>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Public flight tracking remains accessible without an account. Passwords are hashed
                with scrypt on the server and session tokens are held strictly in memory.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
