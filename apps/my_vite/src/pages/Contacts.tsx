// apps/my_vite/src/pages/Contacts.tsx
import { API } from "@domo/config";
import { type User, useAuthStore } from "@domo/state";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

type ContactsUser = User & {
  profilePictureUrl?: string;
};

export interface ContactItem {
  id: string;
  userId?: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  category: string;
}

type ContactFormValues = Omit<ContactItem, "id" | "userId">;

const EMPTY_FORM: ContactFormValues = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  category: "",
};

const ITEMS_PER_PAGE = 10;

function Contacts() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user) as ContactsUser | null;

  const [currentPage, setCurrentPage] = useState(1);
  const [isCreating, setIsCreating] = useState(false);
  const [editingContact, setEditingContact] = useState<ContactItem | null>(
    null,
  );
  const [formState, setFormState] = useState<ContactFormValues>(EMPTY_FORM);

  const {
    data: contacts = [],
    isLoading,
    isError,
    error,
  } = useQuery<ContactItem[]>({
    queryKey: ["contacts"],
    queryFn: async () => {
      const res = await API.get("/contacts");
      if (Array.isArray(res)) return res;
      if (res && typeof res === "object") {
        const record = res as {
          contacts?: ContactItem[];
          data?: ContactItem[];
        };
        if (Array.isArray(record.contacts)) return record.contacts;
        if (Array.isArray(record.data)) return record.data;
      }
      return [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (newContact: ContactFormValues) => {
      await API.post("/contacts", newContact);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      setIsCreating(false);
      setFormState(EMPTY_FORM);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (updated: ContactItem) => {
      await API.put(`/contacts/${updated.id}`, updated);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      setEditingContact(null);
      setFormState(EMPTY_FORM);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await API.delete(`/contacts/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });

  const totalPages = Math.max(1, Math.ceil(contacts.length / ITEMS_PER_PAGE));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedContacts = contacts.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const getInitials = (name?: string) =>
    name
      ? name
          .split(" ")
          .filter(Boolean)
          .map((n) => n[0])
          .join("")
          .toUpperCase()
          .slice(0, 2)
      : "C";
function handleOpenCreate() {
    setEditingContact(null);
    setFormState(EMPTY_FORM);
    setIsCreating(true);
  }

  function handleStartEdit(contact: ContactItem) {
    setIsCreating(false);
    setEditingContact(contact);
    setFormState({
      firstName: contact.firstName ?? "",
      lastName: contact.lastName ?? "",
      email: contact.email ?? "",
      phone: contact.phone ?? "",
      category: contact.category ?? "",
    });
  }

  function handleCloseModal() {
    setIsCreating(false);
    setEditingContact(null);
    setFormState(EMPTY_FORM);
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editingContact) {
      updateMutation.mutate({
        ...editingContact,
        ...formState,
      });
    } else {
      createMutation.mutate(formState);
    }
  }

  function handleDelete(contact: ContactItem) {
    const fullName = `${contact.firstName} ${contact.lastName}`.trim() || contact.email;
    if (window.confirm(`Delete contact "${fullName}"?`)) {
      deleteMutation.mutate(contact.id);
    }
  }

  const isModalOpen = isCreating || editingContact !== null;
  const isSaving = createMutation.isPending || updateMutation.isPending;
  const mutationError = (editingContact ? updateMutation.error : createMutation.error) as
    | { message?: string }
    | null;

  return (
    <main className="container min-h-screen mx-auto px-4 py-20 space-y-8">
      {/* Current User Header + New Contact Button */}
      <section
        aria-labelledby="current-user-heading"
        className="flex flex-col items-center"
      >
        <h1
          id="current-user-heading"
          className="text-2xl text-center font-bold text-dark-hard dark:text-dark-light"
        >
          Current user
        </h1>

        {currentUser ? (
          <div className="mt-4 flex flex-col items-center space-y-2">
            {currentUser.profilePictureUrl ? (
              <img
                src={currentUser.profilePictureUrl}
                alt={currentUser.fullName}
                className="size-20 rounded-full object-cover border-2 border-dark-light shadow"
              />
            ) : (
              <div className="size-20 rounded-full bg-dark-soft text-white flex items-center justify-center text-2xl font-bold shadow">
                {getInitials(currentUser.fullName)}
              </div>
            )}

            <p className="text-4xl font-medium text-center text-dark-hard dark:text-dark-light">
              {currentUser.fullName}
            </p>
            <p className="font-medium text-center text-dark-hard dark:text-dark-light">
              {currentUser.email}
            </p>

            {/* New Contact Button */}
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-blue-500"
            >
              + New Contact
            </button>
          </div>
        ) : (
          <p className="mt-2 text-center">
            Current user information is unavailable.
          </p>
        )}
      </section>

      {/* Create / Edit Contact Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleFormSubmit}
            className="w-full max-w-md rounded-lg bg-dark-hard p-6 text-dark-light shadow-xl border border-dark-soft space-y-4"
          >
            <h3 className="text-xl font-bold text-white">
              {editingContact ? "Edit Contact" : "New Contact"}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="contact-first-name" className="block text-xs mb-1">First Name</label>
                <input
                  id="contact-first-name"
                  type="text"
                  required
                  value={formState.firstName}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, firstName: e.target.value }))
                  }
                  className="w-full rounded border border-dark-soft bg-white/10 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="contact-last-name" className="block text-xs mb-1">Last Name</label>
                <input
                  id="contact-last-name"
                  type="text"
                  required
                  value={formState.lastName}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, lastName: e.target.value }))
                  }
                  className="w-full rounded border border-dark-soft bg-white/10 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-email" className="block text-xs mb-1">Email</label>
              <input
                id="contact-email"
                type="email"
                required
                value={formState.email}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, email: e.target.value }))
                }
                className="w-full rounded border border-dark-soft bg-white/10 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="contact-phone" className="block text-xs mb-1">Phone</label>
              <input
                id="contact-phone"
                type="tel"
                value={formState.phone}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, phone: e.target.value }))
                }
                className="w-full rounded border border-dark-soft bg-white/10 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="contact-category" className="block text-xs mb-1">Category</label>
              <input
                id="contact-category"
                type="text"
                placeholder="e.g. Friend, Work, Family"
                value={formState.category}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, category: e.target.value }))
                }
                className="w-full rounded border border-dark-soft bg-white/10 px-3 py-2 text-sm text-white"
              />
            </div>

            {mutationError && (
              <p className="text-sm text-red-400">
                {mutationError.message || "Failed to save contact."}
              </p>
            )}

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded border border-dark-soft px-4 py-2 text-sm hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {isSaving
                  ? "Saving..."
                  : editingContact
                    ? "Save Changes"
                    : "Create Contact"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Contacts List + Pagination */}
      <section aria-labelledby="contacts-heading">
        <div className="flex items-center justify-between mb-4">
          <h2
            id="contacts-heading"
            className="text-xl font-semibold text-dark-hard dark:text-dark-light"
          >
            All contacts ({contacts.length})
          </h2>
          {contacts.length > 0 && (
            <span className="text-sm text-dark-soft">
              Showing {startIndex + 1}–
              {Math.min(startIndex + ITEMS_PER_PAGE, contacts.length)} of{" "}
              {contacts.length}
            </span>
          )}
        </div>

        {isLoading && <p>Loading contacts...</p>}

        {isError && (
          <p className="text-red-500">
            {(error as { message?: string })?.message ||
              "Failed to load contacts."}
          </p>
        )}

        {!isLoading &&
          !isError &&
          (paginatedContacts.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {paginatedContacts.map((contact, index) => {
                  const fullName =
                    `${contact.firstName ?? ""} ${contact.lastName ?? ""}`.trim() ||
                    "Unnamed Contact";

                  return (
                    <div
                      key={contact.id ?? contact.email ?? index}
                      className="flex flex-col justify-between rounded-lg border border-dark-soft/30 bg-white/5 p-4 shadow space-y-4"
                    >
                      <div className="flex items-start space-x-4">
                        <div className="size-12 shrink-0 rounded-full bg-dark-soft text-white flex items-center justify-center font-bold">
                          {getInitials(fullName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate font-semibold text-dark-hard dark:text-dark-light">
                              {fullName}
                            </p>
                            {contact.category && (
                              <span className="shrink-0 rounded-full bg-blue-500/20 px-2.5 py-0.5 text-xs font-medium text-blue-400">
                                {contact.category}
                              </span>
                            )}
                          </div>
                          {contact.email && (
                            <p className="truncate text-sm text-dark-hard dark:text-dark-light">
                              {contact.email}
                            </p>
                          )}
                          {contact.phone && (
                            <p className="truncate text-sm text-dark-hard dark:text-dark-light">
                              {contact.phone}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex justify-end space-x-2 border-t border-dark-soft/20 pt-3">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(contact)}
                          className="rounded bg-blue-600/80 px-3 py-1 text-xs font-semibold text-white transition hover:bg-blue-600"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => handleDelete(contact)}
                          className="rounded bg-red-600/80 px-3 py-1 text-xs font-semibold text-white transition hover:bg-red-600 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination Controls (10 per page) */}
              {totalPages > 1 && (
                <nav
                  aria-label="Contacts pagination"
                  className="mt-8 flex items-center justify-center space-x-2"
                >
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-dark-soft/40 px-3 py-1.5 text-sm font-medium text-dark-hard dark:text-dark-light disabled:opacity-40 hover:bg-white/10"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                    (page) => (
                      <button
                        key={page}
                        type="button"
                        onClick={() => setCurrentPage(page)}
                        aria-current={currentPage === page ? "page" : undefined}
                        className={`rounded px-3 py-1.5 text-sm font-semibold transition ${
                          currentPage === page
                            ? "bg-blue-600 text-white"
                            : "border border-dark-soft/40 text-dark-hard dark:text-dark-light hover:bg-white/10"
                        }`}
                      >
                        {page}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    disabled={currentPage === totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    className="rounded border border-dark-soft/40 px-3 py-1.5 text-sm font-medium text-dark-hard dark:text-dark-light disabled:opacity-40 hover:bg-white/10"
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          ) : (
            <p className="text-dark-soft">No contacts are available.</p>
          ))}
      </section>
    </main>
  );
}

export { Contacts };
