import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  CheckSquare, ArrowLeft, Building2, Users, Calendar, Clock, AtSign, Square, Send,
  Mail, Video, Phone, MessageSquare, X, Paperclip, Upload, FileText, Trash2, Loader2, ChevronLeft, Plus
} from 'lucide-react';
import { useStore } from '../store/index.js';
import { getCurrentKolkataDate, getCurrentKolkataTime } from '../utils/dateFormat.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import DateInput from '../components/DateInput.jsx';
import { goBackToOrigin } from '../utils/navigation.js';

export default function LogInteraction() {
  const navigate = useNavigate();
  const location = useLocation();

  const handleBack = () => {
    goBackToOrigin(navigate, location, '/interaction-log');
  };
  const {
    user,
    accounts,
    fetchAccounts,
    contacts,
    fetchContacts,
    staffList,
    fetchStaff,
    addInteraction,
    fetchActivityLogs,
    fetchInteractions,
    generateTaskHeader
  } = useStore();

  // Log Interaction Form States
  const [interactionSource, setInteractionSource] = useState('Outlook Mail');
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState(null); // { type: 'success' | 'error', text: string }
  const [subject, setSubject] = useState('');
  const [interactionText, setInteractionText] = useState('');
  const [interactionDate, setInteractionDate] = useState(getCurrentKolkataDate());
  const [interactionTime, setInteractionTime] = useState(getCurrentKolkataTime());
  const [interactionContactId, setInteractionContactId] = useState('');
  const [interactionAccountId, setInteractionAccountId] = useState('');

  const [tasks, setTasks] = useState([
    {
      id: Date.now(),
      taskHeader: '',
      selectedMentions: [],
      mentionSearch: '',
      showMentionDropdown: false,
      taskDueDate: '',
      taskPriority: 'Medium',
      taskDescription: ''
    }
  ]);
  const [attachmentsList, setAttachmentsList] = useState([]);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    setUploading(true);
    const token = useStore.getState().token;

    for (const file of files) {
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.readAsDataURL(file);
          reader.onload = () => resolve(reader.result);
          reader.onerror = (error) => reject(error);
        });

        const res = await fetch('/CustomerPulse/api/interactions/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            name: file.name,
            type: file.type,
            base64
          })
        });

        if (res.ok) {
          const data = await res.json();
          setAttachmentsList(prev => [...prev, data]);
        } else {
          const err = await res.json();
          alert(`Failed to upload ${file.name}: ${err.error || 'Server error'}`);
        }
      } catch (err) {
        console.error(err);
        alert(`Error uploading file ${file.name}`);
      }
    }
    setUploading(false);
    e.target.value = '';
  };

  const handleRemoveAttachment = (index) => {
    setAttachmentsList(prev => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    fetchAccounts(1, '', { limit: 10000 });
    fetchStaff();
    fetchContacts();

    if (location.state?.preselectAccountId) {
      setInteractionAccountId(location.state.preselectAccountId);
    } else if (location.state?.accountId) {
      setInteractionAccountId(location.state.accountId);
    }

    if (location.state?.preselectContactId) {
      setInteractionContactId(location.state.preselectContactId);
    } else if (location.state?.contactId) {
      setInteractionContactId(location.state.contactId);
    }
  }, [location.state]);

  // Account matching fallback if accounts was still loading or passed by name
  useEffect(() => {
    if (accounts?.length) {
      const targetId = location.state?.preselectAccountId || location.state?.accountId;
      const targetName = location.state?.preselectCompanyName || location.state?.companyName;
      const currentMatched = accounts.some(a => String(a.accountId || a.id) === String(interactionAccountId));
      if (!currentMatched && (targetId || targetName)) {
        const match = accounts.find(a =>
          (targetId && (String(a.accountId) === String(targetId) || String(a.id) === String(targetId))) ||
          (targetName && (
            a.companyName?.toLowerCase().trim() === targetName.toLowerCase().trim() ||
            a.companyName?.toLowerCase().includes(targetName.toLowerCase().trim()) ||
            targetName.toLowerCase().includes(a.companyName?.toLowerCase().trim())
          ))
        );
        if (match) {
          setInteractionAccountId(match.accountId || match.id);
        }
      }
    }
  }, [accounts, interactionAccountId, location.state]);

  // Client Contact matching fallback if contacts loaded
  useEffect(() => {
    if (contacts?.length && !interactionContactId) {
      const targetContactId = location.state?.preselectContactId || location.state?.contactId;
      const targetContactName = location.state?.preselectContactName || location.state?.contactName;
      if (targetContactId || targetContactName) {
        const match = contacts.find(c =>
          (targetContactId && (String(c.contactId) === String(targetContactId) || String(c.id) === String(targetContactId))) ||
          (targetContactName && c.name?.toLowerCase().includes(targetContactName.toLowerCase()))
        );
        if (match) {
          setInteractionContactId(match.contactId || match.id);
        }
      }
    }
  }, [contacts, interactionContactId, location.state]);

  // If contact is selected and account is empty, auto-set account from contact
  useEffect(() => {
    if (!interactionAccountId && interactionContactId && contacts?.length) {
      const matchedContact = contacts.find(c => String(c.contactId || c.id) === String(interactionContactId));
      if (matchedContact?.accountId) {
        setInteractionAccountId(matchedContact.accountId);
      }
    }
  }, [contacts, interactionContactId, interactionAccountId]);

  useEffect(() => {
    if (interactionAccountId) {
      fetchContacts(interactionAccountId);
    } else {
      fetchContacts();
    }
  }, [interactionAccountId]);

  // Auto-select contact for account if none selected yet (only if strictly 1 contact exists)
  useEffect(() => {
    if (interactionAccountId && contacts?.length && !interactionContactId) {
      const accContacts = contacts.filter(c =>
        String(c.accountId || c.account_id) === String(interactionAccountId)
      );
      if (accContacts.length === 1) {
        setInteractionContactId(accContacts[0].contactId || accContacts[0].id);
      }
    }
  }, [interactionAccountId, contacts, interactionContactId]);

  // Auto-prefill staff mention in task following Admin vs Account Owner flow
  useEffect(() => {
    if (location.state?.preselectUid || location.state?.preselectName) {
      const targetUid = location.state.preselectUid;
      const targetName = location.state.preselectName;
      if (staffList?.length) {
        const match = staffList.find(s =>
          (targetUid && String(s.uid) === String(targetUid)) ||
          (targetName && s.name?.toLowerCase().trim() === targetName.toLowerCase().replace(/^@/, '').trim())
        );
        if (match) {
          setTasks(prev => {
            if (!prev || prev.length === 0) return prev;
            if (prev[0].selectedMentions.length === 0) {
              const updated = [...prev];
              updated[0] = {
                ...updated[0],
                selectedMentions: [{ uid: match.uid, name: match.name, email: match.email }]
              };
              return updated;
            }
            return prev;
          });
          return;
        }
      }
    }

    if (interactionAccountId && accounts?.length && staffList?.length) {
      const acc = accounts.find(a => String(a.accountId || a.id) === String(interactionAccountId));
      if (!acc) return;

      const accOwnerId = acc?.ownerId || acc?.assignedTo;
      const accOwnerName = acc?.ownerName || acc?.owner;
      const accOwnerEmail = acc?.ownerEmail;

      const accContacts = (contacts || []).filter(c =>
        String(c.accountId || c.account_id) === String(interactionAccountId)
      );

      const keyContactOwners = accContacts
        .map(c => ({
          ownerId: c.ownerId,
          ownerName: c.ownerName,
          ownerEmail: c.ownerEmail,
          contactName: c.name
        }))
        .filter(k => k.ownerId || k.ownerName || k.ownerEmail);

      const isUserMatch = (u, oId, oName, oEmail) => {
        if (!u) return false;
        const uId = String(u.uid || '');
        const uEmail = (u.email || '').toLowerCase().trim();
        const uName = (u.name || '').toLowerCase().trim();
        if (oId && String(oId) === uId) return true;
        if (oEmail && uEmail && oEmail.toLowerCase().trim() === uEmail) return true;
        if (oName && uName && oName.toLowerCase().trim() === uName) return true;
        return false;
      };

      const isAdminUser = (u) => {
        if (!u) return false;
        const role = String(u.role || u.userType || '').toLowerCase();
        const email = String(u.email || u.ownerEmail || '').toLowerCase();
        const uid = String(u.uid || u.ownerId || '');
        const name = String(u.name || u.ownerName || '').toLowerCase();
        return (
          role === 'admin' ||
          uid === 'mock-admin-uid' ||
          email.includes('admin@') ||
          name.includes('admin user')
        );
      };

      const isCurrentUserAdmin = isAdminUser(user);
      const isCurrentUserAccountOwner = !isCurrentUserAdmin && isUserMatch(user, accOwnerId, accOwnerName, accOwnerEmail);
      const isCurrentUserKeyContactOwner = !isCurrentUserAdmin && keyContactOwners.some(k => isUserMatch(user, k.ownerId, k.ownerName, k.ownerEmail));

      let chosen = null;
      if (isCurrentUserAdmin) {
        let accOwnerCandidate = (accOwnerId || accOwnerName)
          ? { ownerId: accOwnerId, ownerName: accOwnerName, ownerEmail: accOwnerEmail }
          : null;
        if (accOwnerCandidate && !isAdminUser(accOwnerCandidate)) {
          chosen = accOwnerCandidate;
        } else {
          chosen = keyContactOwners.find(k => !isAdminUser(k)) || accOwnerCandidate || keyContactOwners[0];
        }
      } else if (isCurrentUserAccountOwner) {
        chosen = keyContactOwners.find(k => !isUserMatch(user, k.ownerId, k.ownerName, k.ownerEmail) && !isAdminUser(k))
          || keyContactOwners.find(k => !isUserMatch(user, k.ownerId, k.ownerName, k.ownerEmail))
          || keyContactOwners[0];
      } else if (isCurrentUserKeyContactOwner) {
        chosen = (accOwnerId || accOwnerName) ? { ownerId: accOwnerId, ownerName: accOwnerName, ownerEmail: accOwnerEmail } : null;
      } else {
        let accOwnerCandidate = (accOwnerId || accOwnerName)
          ? { ownerId: accOwnerId, ownerName: accOwnerName, ownerEmail: accOwnerEmail }
          : null;
        if (accOwnerCandidate && !isAdminUser(accOwnerCandidate)) {
          chosen = accOwnerCandidate;
        } else {
          chosen = keyContactOwners.find(k => !isAdminUser(k)) || accOwnerCandidate || keyContactOwners[0];
        }
      }

      if (chosen) {
        const match = staffList.find(s =>
          (chosen.ownerId && String(s.uid) === String(chosen.ownerId)) ||
          (chosen.ownerEmail && s.email && s.email.toLowerCase().trim() === chosen.ownerEmail.toLowerCase().trim()) ||
          (chosen.ownerName && s.name && s.name.toLowerCase().trim() === chosen.ownerName.toLowerCase().trim())
        );
        if (match && (!isCurrentUserAdmin || !isAdminUser(match))) {
          setTasks(prev => {
            if (!prev || prev.length === 0) return prev;
            if (prev[0].selectedMentions.length === 0) {
              const updated = [...prev];
              updated[0] = {
                ...updated[0],
                selectedMentions: [{ uid: match.uid, name: match.name, email: match.email }]
              };
              return updated;
            }
            return prev;
          });
        }
      }
    }
  }, [interactionAccountId, accounts, contacts, staffList, user, location.state]);

  const channels = [
    { id: 'Outlook Mail', label: 'Outlook Mail', icon: Mail, color: 'text-blue-400' },
    { id: 'Teams Chat', label: 'Teams Chat', icon: MessageSquare, color: 'text-purple-400' },
    { id: 'Phone', label: 'Phone', icon: Phone, color: 'text-emerald-400' },
    { id: 'Face to Face', label: 'Face to Face', icon: Users, color: 'text-amber-400' },
    { id: 'Teams Meeting', label: 'Teams Meeting', icon: Video, color: 'text-rose-400' },
  ];

  const handleLogInteraction = async (e) => {
    e.preventDefault();

    const targetAccountId = interactionAccountId;
    const targetContactId = interactionContactId || (contacts[0]?.contactId);

    if (!targetAccountId) {
      alert('Please select an account.');
      return;
    }
    if (!targetContactId) {
      alert('Please add at least one contact to this account before logging an interaction.');
      return;
    }
    if (!interactionText.trim()) {
      alert('Please enter the interaction notes/message text.');
      return;
    }

    // Validate tasks array
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      const hasAssignees = t.selectedMentions.length > 0;
      const hasDesc = t.taskDescription.trim().length > 0;

      if (hasAssignees && !hasDesc) {
        alert(`Please enter a task description for Task Assignment #${i + 1}.`);
        return;
      }
      if (!hasAssignees && hasDesc) {
        alert(`Please search and select at least one team member for Task Assignment #${i + 1}.`);
        return;
      }
    }

    // Compile actionMentions
    const compiledActionMentions = [];
    tasks.forEach(t => {
      if (t.selectedMentions.length > 0 && t.taskDescription.trim()) {
        t.selectedMentions.forEach(m => {
          compiledActionMentions.push({
            uid: m.uid,
            name: m.name,
            task: t.taskDescription.trim(),
            taskHeader: t.taskHeader ? t.taskHeader.trim() : null,
            dueDate: t.taskDueDate || null,
            priority: t.taskPriority
          });
        });
      }
    });

    if (submitting) return;
    setSubmitting(true);
    setSubmitStatus(null);

    try {
      // Leave subject empty when blank so backend Gemini AI generates a concise title from interactionText
      const derivedSubject = subject.trim();
      const res = await addInteraction({
        accountId: targetAccountId,
        contactId: targetContactId,
        source: interactionSource,
        subject: derivedSubject,
        messageText: interactionText,
        date: interactionDate,
        time: interactionTime,
        attachments: attachmentsList,
        actionMentions: compiledActionMentions
      });

      if (res) {
        setSubmitStatus({ type: 'success', text: 'Interaction saved and assigned successfully!' });
        fetchActivityLogs();
        fetchInteractions();
        setTimeout(() => {
          handleBack();
        }, 650);
      } else {
        setSubmitStatus({ type: 'error', text: 'Failed to save interaction. Please try again.' });
        setSubmitting(false);
      }
    } catch (err) {
      console.error('Error saving interaction:', err);
      setSubmitStatus({ type: 'error', text: err?.message || 'An error occurred while saving the interaction.' });
      setSubmitting(false);
    }
  };

  const handleInteractionTextBlur = async () => {
    if (!interactionText.trim()) return;
    try {
      const generated = await generateTaskHeader(interactionText);
      if (generated && generated !== 'Task Assignment') {
        setSubject(generated);
      }
    } catch (e) {
      console.error('Error generating interaction subject:', e);
    }
  };

  const handleTaskDescriptionBlur = async (taskIdx, desc) => {
    if (!desc.trim()) return;
    try {
      const generated = await generateTaskHeader(desc);
      if (generated && generated !== 'Task Assignment') {
        setTaskField(taskIdx, 'taskHeader', generated);
      }
    } catch (e) {
      console.error('Error generating task header:', e);
    }
  };

  const getMentionSearchQuery = (text) => {
    const lastAtIndex = text.lastIndexOf('@');
    if (lastAtIndex === -1) return '';
    const partAfterAt = text.slice(lastAtIndex + 1);
    return partAfterAt;
  };

  const insertMention = (taskIdx, staffMember) => {
    setTasks(prev => prev.map((t, idx) => {
      if (idx !== taskIdx) return t;

      const lastAtIndex = t.mentionSearch.lastIndexOf('@');
      if (lastAtIndex === -1) return t;
      const beforeAt = t.mentionSearch.slice(0, lastAtIndex);
      const newText = beforeAt + `@${staffMember.name} `;

      const parsed = [];
      staffList.forEach(s => {
        if (newText.includes(`@${s.name}`)) {
          parsed.push({ uid: s.uid, name: s.name });
        }
      });

      return {
        ...t,
        mentionSearch: newText,
        selectedMentions: parsed,
        showMentionDropdown: false
      };
    }));
  };

  const handleMentionSearchChange = (taskIdx, val) => {
    setTasks(prev => prev.map((t, idx) => {
      if (idx !== taskIdx) return t;

      const parsed = [];
      staffList.forEach(s => {
        if (val.includes(`@${s.name}`)) {
          parsed.push({ uid: s.uid, name: s.name });
        }
      });

      return {
        ...t,
        mentionSearch: val,
        selectedMentions: parsed
      };
    }));
  };

  const toggleMention = (taskIdx, staffMember) => {
    setTasks(prev => prev.map((t, idx) => {
      if (idx !== taskIdx) return t;

      const exists = t.selectedMentions.find(m => m.uid === staffMember.uid);
      let updated;
      if (exists) {
        updated = t.selectedMentions.filter(m => m.uid !== staffMember.uid);
      } else {
        updated = [...t.selectedMentions, { uid: staffMember.uid, name: staffMember.name }];
      }

      let text = t.mentionSearch;
      if (exists) {
        text = text.replace(`@${staffMember.name}`, '').replace(/\s+/g, ' ').trim();
      } else {
        text = `@${staffMember.name} ${text}`.replace(/\s+/g, ' ').trim();
      }

      return {
        ...t,
        selectedMentions: updated,
        mentionSearch: text
      };
    }));
  };

  const setTaskField = (taskIdx, field, value) => {
    setTasks(prev => prev.map((t, idx) => {
      if (idx !== taskIdx) return t;
      return { ...t, [field]: value };
    }));
  };

  const addTask = () => {
    setTasks(prev => [
      ...prev,
      {
        id: Date.now() + Math.random(),
        taskHeader: '',
        selectedMentions: [],
        mentionSearch: '',
        showMentionDropdown: false,
        taskDueDate: '',
        taskPriority: 'Medium',
        taskDescription: ''
      }
    ]);
  };

  const removeTask = (taskIdx) => {
    if (tasks.length === 1) {
      // Clear instead of removing the last task
      setTasks([
        {
          id: Date.now(),
          taskHeader: '',
          selectedMentions: [],
          mentionSearch: '',
          showMentionDropdown: false,
          taskDueDate: '',
          taskPriority: 'Medium',
          taskDescription: ''
        }
      ]);
    } else {
      setTasks(prev => prev.filter((_, idx) => idx !== taskIdx));
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleBack}
          className="back-btn"
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
          <span>Back</span>
        </button>
        <h2 className="text-base font-extrabold text-white tracking-wide uppercase">Log Interaction</h2>
      </div>

      <div className="space-y-6">
        <form onSubmit={handleLogInteraction} className="space-y-6">

          {/* Section 1: Channel Type */}
          <div className="space-y-2">
            <label className="text-xs text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
              <MessageSquare className="w-3 h-3 text-slate-400" /> Channel / Interaction Type
            </label>
            <div className="flex gap-2 flex-wrap">
              {channels.map(ch => {
                const Icon = ch.icon;
                const isActive = interactionSource === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setInteractionSource(ch.id)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all duration-150 cursor-pointer ${isActive
                        ? 'bg-primary border-primary text-white shadow-lg shadow-primary/20'
                        : 'bg-dark-900/60 border-slate-800/80 text-slate-300 hover:border-slate-500'
                      }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : ch.color}`} />
                    {ch.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Company & Contact */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
                <Building2 className="w-3 h-3 text-slate-400" /> Account
              </label>
              <SearchableSelect
                value={interactionAccountId}
                onChange={(val) => {
                  setInteractionAccountId(val);
                  setInteractionContactId('');
                }}
                options={accounts || []}
                getOptionValue={(a) => a.accountId || a.id}
                getOptionLabel={(a) => a.companyName || ''}
                getOptionSublabel={(a) => [a.domain, a.industry, a.region].filter(Boolean).join(' · ')}
                placeholder="Search & select account..."
                icon={Building2}
                emptyMessage="No accounts found"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
                <Users className="w-3 h-3 text-slate-400" /> Client Contact
              </label>
              <SearchableSelect
                value={interactionContactId}
                onChange={(val, contactObj) => {
                  setInteractionContactId(val);
                  if (contactObj?.accountId && !interactionAccountId) {
                    setInteractionAccountId(contactObj.accountId);
                  }
                }}
                options={(contacts || []).filter(c =>
                  !interactionAccountId ||
                  String(c.accountId || c.account_id) === String(interactionAccountId) ||
                  ((accounts || []).some(a => String(a.accountId || a.id) === String(interactionAccountId) && a.companyName && c.companyName?.toLowerCase().trim() === a.companyName?.toLowerCase().trim()))
                )}
                getOptionValue={(c) => c.contactId || c.id}
                getOptionLabel={(c) => c.name || ''}
                getOptionSublabel={(c) => [c.designation, c.hierarchyTag, c.ownerName ? `Owner: ${c.ownerName}` : null, c.email].filter(Boolean).join(' — ')}
                placeholder={(!contacts || contacts.length === 0) ? "No contacts found" : "Search & select contact..."}
                icon={Users}
                emptyMessage="No contacts found"
              />
            </div>
          </div>

          {/* Section 3: Date & Time */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
                <Calendar className="w-3 h-3 text-slate-400" /> Date
              </label>
              <DateInput
                value={interactionDate}
                onChange={setInteractionDate}
                className="w-full bg-dark-700/50 border border-slate-350 text-xs rounded-xl p-3 focus:outline-none focus:border-primary/50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
                <Clock className="w-3 h-3 text-slate-400" /> Time
              </label>
              <input
                type="time"
                value={interactionTime}
                onChange={(e) => setInteractionTime(e.target.value)}
                className="w-full bg-dark-700/50 border border-slate-350 text-xs rounded-xl p-3 focus:outline-none focus:border-primary/50 cursor-pointer"
              />
            </div>
          </div>



          {/* Section 4: Notes / Message */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-500 uppercase font-bold tracking-wider">Notes / Message Content *</label>
            <textarea
              value={interactionText}
              onChange={(e) => setInteractionText(e.target.value)}
              onBlur={handleInteractionTextBlur}
              rows={8}
              className="w-full bg-dark-700/50 border border-slate-350 text-xs rounded-xl p-4 focus:outline-none focus:border-primary/50 resize-none leading-relaxed font-semibold"
              placeholder="Paste email content, meeting notes, Teams chat log, call summary... Gemini AI will automatically parse sentiment, detect risks, and update the account health score."
            />
          </div>

          {/* Section: Attachments */}
          <div className="space-y-2">
            <label className="text-xs text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
              <Paperclip className="w-3.5 h-3.5 text-slate-400" /> Attachments (Images, Videos, Docs, Files)
            </label>
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <label className="flex items-center justify-center gap-2 px-4 py-3 bg-dark-900 border border-slate-800/80 hover:border-slate-500 rounded-xl text-xs font-semibold text-slate-300 hover:bg-dark-700 cursor-pointer active:scale-98 transition-all w-fit">
                  <Upload className="w-4 h-4" />
                  <span>Choose Files</span>
                  <input
                    type="file"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
                {uploading && (
                  <span className="text-xs text-slate-400 animate-pulse flex items-center gap-1.5 font-bold">
                    <LoadingSpinner size="xs" />
                    Uploading files to server...
                  </span>
                )}
              </div>

              {/* Uploaded Attachments Preview List */}
              {attachmentsList.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-4 bg-dark-900/60 border border-slate-800 rounded-2xl">
                  {attachmentsList.map((file, idx) => (
                    <div key={idx} className="relative group bg-slate-900/50 border border-slate-800/80 rounded-xl p-3 flex items-center gap-3 overflow-hidden shadow-sm">
                      <div className="shrink-0 w-10 h-10 rounded-lg bg-dark-800 border border-slate-800 flex items-center justify-center overflow-hidden">
                        {file.type.startsWith('image/') ? (
                          <img src={file.url} alt={file.name} className="w-full h-full object-cover" />
                        ) : file.type.startsWith('video/') ? (
                          <Video className="w-5 h-5 text-indigo-400" />
                        ) : (
                          <FileText className="w-5 h-5 text-amber-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-200 truncate pr-4">{file.name}</p>
                        <p className="text-[10px] text-slate-500 font-bold mt-0.5">
                          {(file.size / 1024).toFixed(1)} KB · {file.type.split('/')[1]?.toUpperCase() || 'FILE'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(idx)}
                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-red-400 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Section 5: Action Tracking / Internal Mentions */}
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <label className="text-xs text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
                <AtSign className="w-3.5 h-3.5 text-slate-400" /> Assign Tasks
              </label>
              <button
                type="button"
                onClick={addTask}
                className="bg-primary/10 hover:bg-primary/20 border border-primary/30 text-primary text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Task Assignment
              </button>
            </div>

            <div className="space-y-6">
              {tasks.map((t, taskIdx) => (
                <div key={t.id} className="relative bg-dark-900 border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
                  {/* Remove Button */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800/40">
                    <span className="text-xs font-black text-slate-400 uppercase tracking-wider">
                      Task Assignment #{taskIdx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeTask(taskIdx)}
                      className="text-rose-500 hover:text-rose-600 bg-rose-500/10 border border-rose-500/20 px-2.5 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>

                  {/* Search Assignee */}
                  <div className="space-y-1.5 relative">
                    <label className="text-xs text-slate-400 uppercase font-bold tracking-wider">
                      Assign Team Member(s)
                    </label>
                    <input
                      type="text"
                      value={t.mentionSearch}
                      onFocus={() => setTaskField(taskIdx, 'showMentionDropdown', true)}
                      onChange={(e) => handleMentionSearchChange(taskIdx, e.target.value)}
                      onBlur={() => setTimeout(() => setTaskField(taskIdx, 'showMentionDropdown', false), 150)}
                      placeholder="Type @name to search and assign team members..."
                      className="w-full bg-dark-700/50 border border-slate-350 text-xs rounded-xl p-3 focus:outline-none focus:border-primary/50 text-black placeholder-slate-450 font-semibold"
                    />

                    {t.showMentionDropdown && (() => {
                      const query = getMentionSearchQuery(t.mentionSearch);
                      const filteredStaff = staffList.filter(s =>
                        s.name.toLowerCase().includes(query.toLowerCase()) ||
                        s.email.toLowerCase().includes(query.toLowerCase())
                      );
                      if (filteredStaff.length === 0 || !t.mentionSearch.includes('@')) return null;
                      return (
                        <div className="absolute z-55 w-full top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto">
                          {filteredStaff.map(s => {
                            const isSelected = t.selectedMentions.some(m => m.uid === s.uid);
                            return (
                              <button
                                key={s.uid}
                                type="button"
                                onMouseDown={() => insertMention(taskIdx, s)}
                                className={`w-full flex items-center justify-between px-3 py-2.5 text-xs text-slate-700 ${isSelected ? 'bg-primary/5 text-primary' : ''
                                  }`}
                              >
                                <div className="flex flex-col items-start text-left">
                                  <span className="font-bold text-black">{s.name}</span>
                                  <span className="text-xs text-slate-500 font-semibold">{s.position || s.jobRole || s.role}{s.department ? ` · ${s.department}` : ''}</span>
                                </div>
                                {isSelected ? <CheckSquare className="w-3.5 h-3.5 text-primary" /> : <Square className="w-3.5 h-3.5 text-slate-400" />}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Selected Assignees List */}
                  {t.selectedMentions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      <span className="text-[10px] text-slate-400 font-bold self-center uppercase tracking-wider">Assigned:</span>
                      {t.selectedMentions.map(m => (
                        <span
                          key={m.uid}
                          className="flex items-center gap-1 bg-primary/10 border border-primary/30 text-primary text-xs font-semibold rounded-full px-2.5 py-1"
                        >
                          @{m.name}
                          <button type="button" onClick={() => toggleMention(taskIdx, m)} className="hover:text-red-500 ml-1 cursor-pointer">
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}



                  {/* Description Box */}
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-500 uppercase font-bold tracking-wider">
                      Task Description details (Optional if no team member assigned)
                    </label>
                    <textarea
                      value={t.taskDescription}
                      onChange={(e) => setTaskField(taskIdx, 'taskDescription', e.target.value)}
                      onBlur={(e) => handleTaskDescriptionBlur(taskIdx, e.target.value)}
                      rows={3}
                      className="w-full bg-dark-700/50 border border-slate-350 text-xs rounded-xl p-3 focus:outline-none focus:border-primary/50 text-black font-semibold resize-none"
                      placeholder="Enter the specific task instruction or description for the assignee..."
                    />
                  </div>

                  {/* Metadata: Due Date & Priority */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-800/40">
                    <div className="space-y-1.5">
                      <label className="text-xs text-slate-500 uppercase font-bold tracking-wider">
                        Task Due Date
                      </label>
                      <DateInput
                        value={t.taskDueDate}
                        onChange={(val) => setTaskField(taskIdx, 'taskDueDate', val)}
                        className="w-full bg-dark-700/50 border border-slate-350 text-xs rounded-xl p-3 focus:outline-none focus:border-primary/50 text-black"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs text-slate-500 uppercase font-bold tracking-wider">
                        Task Priority
                      </label>
                      <select
                        value={t.taskPriority}
                        onChange={(e) => setTaskField(taskIdx, 'taskPriority', e.target.value)}
                        className="w-full bg-dark-700/50 border border-slate-350 text-xs rounded-xl p-3 focus:outline-none focus:border-primary/50 text-black cursor-pointer"
                      >
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Form Actions */}
          {submitStatus && (
            <div className={`px-4 py-3 rounded-xl text-xs font-bold border ${
              submitStatus.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}>
              {submitStatus.text}
            </div>
          )}
          <div className="border-t border-slate-800 pt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleBack}
              disabled={submitting}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg px-6 py-3 border border-slate-700/50 cursor-pointer active:scale-98 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bg-primary hover:bg-blue-600 text-xs text-white font-semibold rounded-lg px-8 py-3 shadow-lg active:scale-98 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-70 disabled:cursor-wait"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 text-white animate-spin" />
                  {submitStatus?.type === 'success' ? 'Saved! Redirecting...' : 'Saving & Assigning...'}
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 text-white" />
                  Save & Assign Interaction
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
