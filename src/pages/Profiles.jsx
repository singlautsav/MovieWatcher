import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useUser } from '../context/userContext';
import {
  Plus,
  User,
  Trash2,
  Download,
  Upload,
  Pencil,
  Check,
  X,
  ArrowLeft,
  Globe,
} from 'lucide-react';
import { exportUserData, parseImportedUserData } from '../services/storage';
import { WATCH_REGIONS } from '../services/availability';

const COLORS = ['#e50914', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

const Profiles = () => {
  const navigate = useNavigate();
  const {
    data,
    activeProfile,
    watchRegion,
    setWatchRegion,
    setActiveProfileId,
    createProfile,
    renameProfile,
    deleteProfile,
    importProfiles,
  } = useUser();

  const [isCreating, setIsCreating] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [backupMessage, setBackupMessage] = useState('');
  const fileInputRef = useRef(null);
  const backupMsgTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (backupMsgTimerRef.current) {
        clearTimeout(backupMsgTimerRef.current);
      }
    };
  }, []);

  const scheduleBackupMsgClear = (delayMs) => {
    if (backupMsgTimerRef.current) {
      clearTimeout(backupMsgTimerRef.current);
    }
    backupMsgTimerRef.current = setTimeout(() => {
      setBackupMessage('');
      backupMsgTimerRef.current = null;
    }, delayMs);
  };

  const handleSelectProfile = (profileId) => {
    setActiveProfileId(profileId);
    navigate('/');
  };

  const handleCreate = (e) => {
    e.preventDefault();
    if (newProfileName.trim()) {
      const color = COLORS[data.profiles.length % COLORS.length];
      createProfile(newProfileName.trim(), color);
      setNewProfileName('');
      setIsCreating(false);
    }
  };

  const startEditing = (profile) => {
    setEditingId(profile.id);
    setEditingName(profile.name);
  };

  const handleRenameSubmit = (e, profileId) => {
    e.preventDefault();
    if (editingName.trim()) {
      renameProfile(profileId, editingName.trim());
    }
    setEditingId(null);
    setEditingName('');
  };

  const handleExport = () => {
    exportUserData(data);
    setBackupMessage('Profiles exported.');
    scheduleBackupMsgClear(3000);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (backupMsgTimerRef.current) {
      clearTimeout(backupMsgTimerRef.current);
      backupMsgTimerRef.current = null;
    }
    try {
      const text = await file.text();
      const imported = parseImportedUserData(text);
      if (imported.length === 0) {
        setBackupMessage('No valid profiles found in file.');
      } else {
        importProfiles(imported);
        setBackupMessage(
          `Imported ${imported.length} profile${imported.length > 1 ? 's' : ''}.`
        );
      }
    } catch {
      setBackupMessage('Could not read backup file.');
    } finally {
      e.target.value = '';
      scheduleBackupMsgClear(3500);
    }
  };

  return (
    <div className="profiles-page page-enter">
      <div className="profiles-container">
        <div className="profiles-top-bar">
          <Link to="/" className="profiles-back-link">
            <ArrowLeft size={16} />
            <span>Back to Home</span>
          </Link>
        </div>

        <h1>Who&apos;s watching?</h1>

        <div className="profiles-list">
          {data.profiles.map((p) => {
            const isActive = activeProfile?.id === p.id;
            const isEditing = editingId === p.id;

            return (
              <div
                key={p.id}
                className={`profile-card ${isActive ? 'active-profile' : ''}`}
              >
                <button
                  type="button"
                  className="profile-avatar"
                  style={{ backgroundColor: p.color }}
                  onClick={() => handleSelectProfile(p.id)}
                  aria-label={`Switch to ${p.name} profile`}
                >
                  <User size={48} color="white" />
                </button>

                {isEditing ? (
                  <form
                    className="profile-rename-form"
                    onSubmit={(e) => handleRenameSubmit(e, p.id)}
                  >
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      maxLength={15}
                      aria-label={`Rename ${p.name}`}
                      autoFocus
                    />
                    <button type="submit" aria-label="Save profile name" className="profile-inline-btn save">
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel rename"
                      className="profile-inline-btn cancel"
                      onClick={() => setEditingId(null)}
                    >
                      <X size={14} />
                    </button>
                  </form>
                ) : (
                  <div className="profile-name-row">
                    <h3>{p.name}</h3>
                    {isActive && <span className="profile-active-badge">Active</span>}
                  </div>
                )}

                <div className="profile-card-actions">
                  <button
                    type="button"
                    className="edit-profile"
                    onClick={() => startEditing(p)}
                    aria-label={`Rename ${p.name} profile`}
                    title="Rename profile"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="delete-profile"
                    onClick={() => {
                      if (editingId === p.id) {
                        setEditingId(null);
                        setEditingName('');
                      }
                      deleteProfile(p.id);
                    }}
                    aria-label={`Delete ${p.name} profile`}
                    title="Delete profile"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}

          {data.profiles.length < 5 && !isCreating && (
            <div className="profile-card">
              <button
                type="button"
                className="profile-avatar add-profile"
                onClick={() => setIsCreating(true)}
                aria-label="Add new profile"
              >
                <Plus size={48} color="white" />
              </button>
              <h3>Add Profile</h3>
            </div>
          )}
        </div>

        {isCreating && (
          <form className="create-profile-form glass-panel" onSubmit={handleCreate}>
            <h2>Add Profile</h2>
            <input
              type="text"
              placeholder="Name"
              aria-label="New profile name"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              autoFocus
              maxLength={15}
            />
            <div className="form-buttons">
              <button
                type="button"
                className="btn cancel-btn"
                onClick={() => setIsCreating(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn submit-btn">
                Create
              </button>
            </div>
          </form>
        )}

        <div className="profiles-region-bar glass-panel">
          <div className="profiles-region-label">
            <Globe size={16} color="var(--primary)" />
            <span>
              OTT Region for <strong>{activeProfile?.name || 'Personal'}</strong>
            </span>
          </div>
          <select
            aria-label="OTT streaming region for active profile"
            value={watchRegion}
            onChange={(e) => setWatchRegion(e.target.value)}
            className="custom-select profiles-region-select"
          >
            {WATCH_REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <div className="profiles-backup-bar">
          {data.profiles.length > 0 && (
            <button type="button" className="profile-backup-btn" onClick={handleExport}>
              <Download size={14} />
              <span>Export Backup</span>
            </button>
          )}
          <button
            type="button"
            className="profile-backup-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} />
            <span>Import Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            style={{ display: 'none' }}
          />
        </div>
        {backupMessage && <p className="profiles-backup-msg">{backupMessage}</p>}
      </div>
    </div>
  );
};

export default Profiles;
