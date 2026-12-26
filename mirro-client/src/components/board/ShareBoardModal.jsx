import { useEffect, useState } from 'react';
import { Button, Modal, Spinner } from '@heroui/react';
import { Search, Trash2, UserPlus, X } from 'lucide-react';
import { boardsApi } from '../../api/boardsApi';
import { Avatar, colorFor } from '../../ui/Avatar';
import { StatusChip } from '../../ui/StatusChip';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { ROLE_META, SHARE_ROLES } from '../boards/roleMeta';

export function ShareBoardModal({ boardId, boardTitle, isOwner, isOpen, onOpenChange }) {
  const [owner, setOwner] = useState(null);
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

    boardsApi
      .listMembers(boardId)
      .then((json) => {
        if (!active) return;
        setOwner(json.data.owner);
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
  }, [boardId, isOpen]);

  useEffect(() => {
    if (!isOpen || !isOwner || !dropdownOpen || selectedUser) return;
    let active = true;

    const timer = setTimeout(() => {
      setSearching(true);
      boardsApi
        .searchUsers(boardId, query)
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
  }, [boardId, dropdownOpen, isOpen, isOwner, query, selectedUser]);

  async function handleAddMember() {
    if (!selectedUser) {
      setError('Select a user from the search list first.');
      return;
    }

    setError('');
    setAdding(true);
    try {
      const json = await boardsApi.addMember(boardId, {
        userId: selectedUser.id,
        role: selectedRole,
      });
      setMembers((prev) => [...prev, json.data.member]);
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
      const json = await boardsApi.updateMemberRole(boardId, memberUserId, nextRole);
      setMembers((prev) =>
        prev.map((item) => (item.user.id === memberUserId ? json.data.member : item))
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
      await boardsApi.removeMember(boardId, memberUserId);
      setMembers((prev) => prev.filter((item) => item.user.id !== memberUserId));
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
            <Modal.Heading className="pr-6">Share &ldquo;{boardTitle}&rdquo;</Modal.Heading>
          </Modal.Header>

          <Modal.Body className="space-y-5 overflow-visible">
            {error && <AlertMessage status="danger" title={error} role="alert" />}

            {isOwner && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Add people</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    {selectedUser ? (
                      <div className="flex h-10 min-w-0 items-center justify-between gap-2 rounded-xl border border-separator bg-surface-secondary px-3 text-sm">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium leading-tight">{selectedUser.name}</p>
                          <p className="truncate text-xs text-muted leading-tight">{selectedUser.email}</p>
                        </div>
                        <button
                          type="button"
                          aria-label="Clear selected user"
                          className="shrink-0 cursor-pointer text-muted hover:text-foreground"
                          onClick={() => {
                            setSelectedUser(null);
                            setQuery('');
                            setDropdownOpen(true);
                          }}
                        >
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex h-10 min-w-0 items-center gap-2 rounded-xl border border-separator bg-background px-3 focus-within:border-accent">
                        <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
                        <input
                          type="text"
                          value={query}
                          placeholder="Search by name or email..."
                          className="min-w-0 w-full bg-transparent text-sm outline-none placeholder:text-muted"
                          onFocus={() => setDropdownOpen(true)}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setDropdownOpen(true);
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      aria-label="Role for new member"
                      value={selectedRole}
                      onChange={(e) => setSelectedRole(e.target.value)}
                      className="h-10 w-32 shrink-0 rounded-xl border border-separator bg-background px-3 text-sm outline-none focus:border-accent"
                    >
                      {SHARE_ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>

                    <Button
                      variant="primary"
                      className="h-10 shrink-0 px-4"
                      isDisabled={!selectedUser || adding}
                      onPress={handleAddMember}
                    >
                      {adding ? <Spinner size="sm" /> : <UserPlus className="size-4" aria-hidden="true" />}
                      Add
                    </Button>
                  </div>
                </div>

                {dropdownOpen && !selectedUser && (
                  <div className="max-h-52 w-full overflow-y-auto rounded-xl border border-separator bg-background shadow-sm">
                    {searching ? (
                      <div className="flex items-center justify-center gap-2 px-3 py-4 text-sm text-muted">
                        <Spinner size="sm" />
                        Searching...
                      </div>
                    ) : results.length === 0 ? (
                      <p className="px-3 py-3 text-sm text-muted">No matching users found.</p>
                    ) : (
                      results.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left hover:bg-surface-secondary"
                          onClick={() => {
                            setSelectedUser(u);
                            setDropdownOpen(false);
                          }}
                        >
                          <Avatar
                            name={u.name}
                            src={u.avatarUrl || undefined}
                            color={colorFor(u.name)}
                            size="sm"
                            variant="soft"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{u.name}</p>
                            <p className="truncate text-xs text-muted">{u.email}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium">People with access</p>

              {loading ? (
                <div className="flex justify-center py-6">
                  <Spinner />
                </div>
              ) : (
                <ul className="divide-y divide-separator rounded-xl border border-separator">
                  {owner && (
                    <li className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          name={owner.name}
                          src={owner.avatarUrl || undefined}
                          color={colorFor(owner.name)}
                          size="sm"
                          variant="soft"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{owner.name}</p>
                          <p className="truncate text-xs text-muted">{owner.email}</p>
                        </div>
                      </div>
                      <StatusChip color={ROLE_META.OWNER.color} size="sm">
                        {ROLE_META.OWNER.label}
                      </StatusChip>
                    </li>
                  )}

                  {members.map((member) => {
                    const roleInfo = ROLE_META[member.role] || ROLE_META.VIEWER;
                    const busy = busyUserId === member.user.id;

                    return (
                      <li key={member.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            name={member.user.name}
                            src={member.user.avatarUrl || undefined}
                            color={colorFor(member.user.name)}
                            size="sm"
                            variant="soft"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{member.user.name}</p>
                            <p className="truncate text-xs text-muted">{member.user.email}</p>
                          </div>
                        </div>

                        {isOwner ? (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <select
                              aria-label={`Change role for ${member.user.name}`}
                              value={member.role}
                              disabled={busy}
                              onChange={(e) => handleRoleChange(member.user.id, e.target.value)}
                              className="h-8 rounded-lg border border-separator bg-background px-2 text-xs outline-none focus:border-accent"
                            >
                              {SHARE_ROLES.map((r) => (
                                <option key={r.value} value={r.value}>
                                  {r.label}
                                </option>
                              ))}
                            </select>

                            <Button
                              size="sm"
                              variant="ghost"
                              isIconOnly
                              isDisabled={busy}
                              aria-label={`Remove ${member.user.name}`}
                              onPress={() => handleRemove(member.user.id)}
                            >
                              {busy ? (
                                <Spinner size="sm" />
                              ) : (
                                <Trash2 className="size-4 text-danger" aria-hidden="true" />
                              )}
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

                  {members.length === 0 && (
                    <li className="px-3 py-3 text-center text-xs text-muted">
                      Not shared with anyone else yet.
                    </li>
                  )}
                </ul>
              )}
            </div>
          </Modal.Body>

          <Modal.Footer>
            <Button variant="secondary" onPress={() => onOpenChange(false)}>
              Done
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
