import { useEffect, useState } from 'react';
import { Button, Modal, Spinner } from '@heroui/react';
import { Search, Trash2, UserPlus, X } from 'lucide-react';
import { workspacesApi } from '../../api/workspacesApi';
import { Avatar, colorFor } from '../../ui/Avatar';
import { StatusChip } from '../../ui/StatusChip';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { SHARE_WORKSPACE_ROLES, WORKSPACE_ROLE_META } from './workspaceRoleMeta';

export function ManageWorkspaceAccessModal({
  workspaceId,
  workspaceName,
  isOwner,
  isOpen,
  onOpenChange,
  onMembersChanged,
}) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedRole, setSelectedRole] = useState('VIEWER');
  const [adding, setAdding] = useState(false);
  const [busyUserId, setBusyUserId] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    workspacesApi
      .listAccess(workspaceId)
      .then((json) => {
        if (!active) return;
        setMembers(json.data.members || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, workspaceId]);

  useEffect(() => {
    if (!isOpen || !isOwner || !dropdownOpen || selectedUser) return;
    let active = true;

    const timer = setTimeout(() => {
      setSearching(true);
      workspacesApi
        .searchUsers(workspaceId, query)
        .then((json) => {
          if (!active) return;
          setResults(json.data.users || []);
        })
        .catch(() => {
          if (!active) return;
          setResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [dropdownOpen, isOpen, isOwner, query, selectedUser, workspaceId]);

  async function handleAddMember() {
    if (!selectedUser) {
      setError('Select a user from the search list first.');
      return;
    }

    setError('');
    setAdding(true);
    try {
      const json = await workspacesApi.addAccess(workspaceId, {
        userId: selectedUser.id,
        role: selectedRole,
      });
      const next = [...members, json.data.member];
      setMembers(next);
      onMembersChanged?.(next.length);
      setSelectedUser(null);
      setQuery('');
      setResults([]);
      setDropdownOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function handleRoleChange(memberUserId, nextRole) {
    setError('');
    setBusyUserId(memberUserId);
    try {
      const json = await workspacesApi.updateAccessRole(workspaceId, memberUserId, nextRole);
      setMembers((prev) =>
        prev.map((item) => (item.userId === memberUserId ? json.data.member : item))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRemove(memberUserId) {
    setError('');
    setBusyUserId(memberUserId);
    try {
      await workspacesApi.removeAccess(workspaceId, memberUserId);
      const next = members.filter((item) => item.userId !== memberUserId);
      setMembers(next);
      onMembersChanged?.(next.length);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-xl">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading className="pr-6">Share “{workspaceName}”</Modal.Heading>
          </Modal.Header>

          <Modal.Body className="space-y-5">
            <p className="text-xs text-muted">
              Anyone with workspace access automatically gets <strong>Viewer</strong> access to boards
              in this workspace, while preserving any existing higher board permissions.
            </p>

            {error && <AlertMessage status="danger" title={error} role="alert" />}

            {isOwner && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Add people</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    {selectedUser ? (
                      <div className="flex h-10 items-center justify-between gap-2 rounded-xl border border-separator bg-surface-secondary px-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar
                            name={selectedUser.name}
                            src={selectedUser.avatarUrl || undefined}
                            color={colorFor(selectedUser.name)}
                            size="sm"
                            variant="soft"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium">{selectedUser.name}</p>
                            <p className="truncate text-[11px] text-muted">{selectedUser.email}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(null);
                            setDropdownOpen(true);
                          }}
                          aria-label="Clear selected user"
                          className="rounded p-1 text-muted hover:text-foreground"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="relative flex items-center">
                          <Search className="pointer-events-none absolute left-3 size-4 text-muted" aria-hidden="true" />
                          <input
                            type="text"
                            value={query}
                            onFocus={() => setDropdownOpen(true)}
                            onChange={(e) => {
                              setQuery(e.target.value);
                              setDropdownOpen(true);
                            }}
                            placeholder="Search name or email..."
                            className="h-10 w-full rounded-xl border border-separator bg-background pl-9 pr-3 text-sm outline-none focus:border-accent"
                          />
                        </div>

                        {dropdownOpen && (
                          <div className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-separator bg-background p-1 shadow-lg">
                            {searching ? (
                              <div className="flex justify-center py-4">
                                <Spinner size="sm" />
                              </div>
                            ) : results.length === 0 ? (
                              <p className="px-3 py-3 text-center text-xs text-muted">
                                No matching users found.
                              </p>
                            ) : (
                              results.map((u) => (
                                <button
                                  key={u.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedUser(u);
                                    setDropdownOpen(false);
                                  }}
                                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-surface-secondary"
                                >
                                  <Avatar
                                    name={u.name}
                                    src={u.avatarUrl || undefined}
                                    color={colorFor(u.name)}
                                    size="sm"
                                    variant="soft"
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">{u.name}</p>
                                    <p className="truncate text-xs text-muted">{u.email}</p>
                                  </div>
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      aria-label="Workspace role"
                      value={selectedRole}
                      onChange={(e) => setSelectedRole(e.target.value)}
                      className="h-10 rounded-xl border border-separator bg-background px-3 text-sm outline-none focus:border-accent"
                    >
                      {SHARE_WORKSPACE_ROLES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <Button
                      variant="primary"
                      className="h-10 shrink-0"
                      isDisabled={adding || !selectedUser}
                      onPress={handleAddMember}
                    >
                      {adding ? <Spinner size="sm" /> : <UserPlus className="size-4" aria-hidden="true" />}
                      Add
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium">People with access ({members.length})</p>
              {loading ? (
                <div className="flex justify-center py-6">
                  <Spinner />
                </div>
              ) : (
                <ul className="max-h-64 divide-y divide-separator overflow-y-auto rounded-xl border border-separator">
                  {members.map((item) => {
                    const roleInfo = WORKSPACE_ROLE_META[item.role] || WORKSPACE_ROLE_META.VIEWER;
                    const isMemberOwner = item.role === 'OWNER';
                    const isBusy = busyUserId === item.userId;

                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            name={item.user?.name || '?'}
                            src={item.user?.avatarUrl || undefined}
                            color={colorFor(item.user?.name || '')}
                            size="sm"
                            variant="soft"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{item.user?.name}</p>
                            <p className="truncate text-xs text-muted">{item.user?.email}</p>
                          </div>
                        </div>

                        {isOwner && !isMemberOwner ? (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <select
                              aria-label={`Role for ${item.user?.name}`}
                              value={item.role}
                              disabled={isBusy}
                              onChange={(e) => handleRoleChange(item.userId, e.target.value)}
                              className="h-8 rounded-lg border border-separator bg-background px-2 text-xs outline-none focus:border-accent"
                            >
                              {SHARE_WORKSPACE_ROLES.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            <Button
                              isIconOnly
                              size="sm"
                              variant="ghost"
                              aria-label={`Remove ${item.user?.name}`}
                              isDisabled={isBusy}
                              onPress={() => handleRemove(item.userId)}
                            >
                              <Trash2 className="size-4 text-danger" aria-hidden="true" />
                            </Button>
                          </div>
                        ) : (
                          <StatusChip color={roleInfo.color} size="sm">
                            {roleInfo.label}
                          </StatusChip>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Modal.Body>

          <Modal.Footer>
            <Button variant="secondary" onPress={() => onOpenChange(false)}>
              Close
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
