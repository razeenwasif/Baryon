import SwiftUI

// Two-way sync with Baryon's embedded Vorssaint tasks (todos.json) and notes (Scratchpad.json / md-notes/*.md).
struct VorssaintTodosSectionView: View {
    @Environment(LinkClient.self) private var link
    @State private var todos: [VorssaintTodo] = []
    @State private var loaded = false
    @State private var loading = false
    @State private var problem: String?
    @State private var draftTitle = ""
    @State private var draftPriority = 0
    @State private var adding = false
    @State private var showDone = false

    private var openTodos: [VorssaintTodo] { todos.filter { !$0.done } }
    private var doneTodos: [VorssaintTodo] { todos.filter(\.done) }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let problem { Text(problem).font(.footnote).foregroundStyle(Color.removed) }

            StratusCard(padding: 12) {
                HStack(spacing: 10) {
                    TextField("Add a Vorssaint task…", text: $draftTitle)
                        .font(.subheadline)
                        .foregroundStyle(Color.ink)
                        .submitLabel(.done)
                        .onSubmit { addTodo() }

                    Button { draftPriority = (draftPriority + 1) % 4 } label: {
                        Text(draftPriority > 0 ? "!\(draftPriority)" : "P0")
                            .font(.caption.weight(.semibold).monospacedDigit())
                            .foregroundStyle(priorityColor(draftPriority))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 5)
                            .background(priorityColor(draftPriority).opacity(0.14), in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Cycle task priority")

                    Button(action: addTodo) {
                        Image(systemName: adding ? "hourglass" : "plus.circle.fill")
                            .font(.system(size: 22))
                            .foregroundStyle(draftTitle.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? Color.muted : Color.accent)
                    }
                    .buttonStyle(.plain)
                    .disabled(adding || draftTitle.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .accessibilityLabel("Add Vorssaint task")
                }
            }
            .padding(.top, 4)

            if loading && !loaded {
                HStack { Spacer(); ProgressView().tint(Color.dim); Spacer() }.padding(.vertical, 32)
            } else {
                HStack {
                    StratusSectionHeader(title: "Open", color: .working, trailing: "\(openTodos.count)")
                    Button { Task { await refresh() } } label: {
                        Image(systemName: "arrow.clockwise")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(Color.muted)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Sync tasks")
                }
                .padding(.top, 4)

                if openTodos.isEmpty {
                    StratusCard {
                        Text("No open Vorssaint tasks. Add one above or from the Vorssaint notch on \(link.macName).")
                            .font(.subheadline)
                            .foregroundStyle(Color.dim)
                    }
                } else {
                    StratusCard(padding: 0, radius: 16) {
                        VStack(spacing: 0) {
                            ForEach(Array(openTodos.enumerated()), id: \.element.id) { index, item in
                                if index > 0 { Divider().overlay(Color.hairline) }
                                todoRow(item)
                            }
                        }
                    }
                }

                if !doneTodos.isEmpty {
                    Button { withAnimation(.snappy) { showDone.toggle() } } label: {
                        HStack {
                            StratusSectionHeader(title: "Completed", color: .soft, trailing: "\(doneTodos.count)")
                            Image(systemName: showDone ? "chevron.down" : "chevron.right")
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(Color.muted)
                        }
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 8)

                    if showDone {
                        StratusCard(padding: 0, radius: 16) {
                            VStack(spacing: 0) {
                                ForEach(Array(doneTodos.enumerated()), id: \.element.id) { index, item in
                                    if index > 0 { Divider().overlay(Color.hairline) }
                                    todoRow(item)
                                }
                            }
                        }
                    }
                }
            }
        }
        .task { await refresh() }
    }

    private func todoRow(_ item: VorssaintTodo) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Button { toggle(item) } label: {
                Image(systemName: item.done ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 20))
                    .foregroundStyle(item.done ? Color.added : Color.soft)
                    .frame(width: 28, height: 28)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(item.done ? "Mark \(item.title) incomplete" : "Complete \(item.title)")

            VStack(alignment: .leading, spacing: 4) {
                Text(item.title)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(item.done ? Color.dim : Color.ink)
                    .strikethrough(item.done)
                    .multilineTextAlignment(.leading)
                if item.priority > 0 || !item.due.isEmpty || !item.profile.isEmpty {
                    HStack(spacing: 6) {
                        if item.priority > 0 {
                            StratusBadge(text: "P\(item.priority)", tint: priorityColor(item.priority))
                        }
                        if !item.due.isEmpty {
                            StratusBadge(text: item.time.isEmpty ? item.due : "\(item.due) \(item.time)", tint: .working)
                        }
                        if !item.profile.isEmpty && item.profile != "Personal" {
                            StratusBadge(text: item.profile, tint: .dim)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            Button { delete(item) } label: {
                Image(systemName: "trash")
                    .font(.caption)
                    .foregroundStyle(Color.muted)
                    .frame(width: 28, height: 28)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Delete \(item.title)")
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
    }

    private func priorityColor(_ priority: Int) -> Color {
        switch priority {
        case 1: return .removed
        case 2: return .asking
        case 3: return .working
        default: return .muted
        }
    }

    private func refresh() async {
        loading = true
        defer { loading = false }
        do {
            let snap = try await link.vorssaintSync()
            todos = snap.todos
            loaded = true
            problem = nil
        } catch {
            problem = error.localizedDescription
        }
    }

    private func addTodo() {
        let clean = draftTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty, !adding else { return }
        adding = true
        problem = nil
        let priority = draftPriority
        draftTitle = ""
        draftPriority = 0
        Task {
            defer { adding = false }
            do {
                let res = try await link.vorssaintAddTodo(title: clean, priority: priority)
                todos = res.todos
            } catch {
                problem = error.localizedDescription
                draftTitle = clean
            }
        }
    }

    private func toggle(_ item: VorssaintTodo) {
        let nextDone = !item.done
        if let idx = todos.firstIndex(where: { $0.id == item.id }) {
            todos[idx].done = nextDone
        }
        Task {
            do {
                let res = try await link.vorssaintToggleTodo(id: item.id, done: nextDone)
                todos = res.todos
                problem = nil
            } catch {
                problem = error.localizedDescription
                await refresh()
            }
        }
    }

    private func delete(_ item: VorssaintTodo) {
        todos.removeAll { $0.id == item.id }
        Task {
            do {
                let res = try await link.vorssaintDeleteTodo(id: item.id)
                todos = res.todos
                problem = nil
            } catch {
                problem = error.localizedDescription
                await refresh()
            }
        }
    }
}

struct VorssaintNotesSectionView: View {
    @Environment(LinkClient.self) private var link
    @State private var notes: [VorssaintNote] = []
    @State private var loaded = false
    @State private var loading = false
    @State private var problem: String?
    @State private var creating = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let problem { Text(problem).font(.footnote).foregroundStyle(Color.removed) }

            HStack {
                StratusSectionHeader(title: "Vorssaint Notes", color: .soft, trailing: loaded ? "\(notes.count)" : nil)
                Button { Task { await refresh() } } label: {
                    Image(systemName: "arrow.clockwise")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color.muted)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Sync notes")

                Button { creating = true } label: {
                    Label("New", systemImage: "plus")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color.ink)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Color.accent, in: Capsule())
                }
                .buttonStyle(.plain)
            }
            .padding(.top, 4)

            if loading && !loaded {
                HStack { Spacer(); ProgressView().tint(Color.dim); Spacer() }.padding(.vertical, 32)
            } else if notes.isEmpty {
                StratusCard {
                    Text("No Vorssaint notes yet. Create one here or write in Vorssaint Scratchpad on \(link.macName).")
                        .font(.subheadline)
                        .foregroundStyle(Color.dim)
                }
            } else {
                ForEach(notes) { note in
                    NavigationLink {
                        VorssaintNoteEditorScreen(existing: note) { updated in
                            notes = updated
                        }
                    } label: {
                        StratusCard(padding: 14) {
                            VStack(alignment: .leading, spacing: 6) {
                                HStack {
                                    Text(note.name)
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(Color.ink)
                                        .lineLimit(1)
                                    Spacer(minLength: 8)
                                    if let date = parsedDate(note.updatedAt) {
                                        Text(date.formatted(.relative(presentation: .named)))
                                            .font(.caption2)
                                            .foregroundStyle(Color.muted)
                                    }
                                    Image(systemName: "chevron.right")
                                        .font(.caption2)
                                        .foregroundStyle(Color.muted)
                                }
                                let snippet = note.text.trimmingCharacters(in: .whitespacesAndNewlines)
                                if !snippet.isEmpty {
                                    Text(snippet)
                                        .font(.caption)
                                        .foregroundStyle(Color.dim)
                                        .lineLimit(3)
                                        .multilineTextAlignment(.leading)
                                }
                            }
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .task { await refresh() }
        .sheet(isPresented: $creating) {
            NavigationStack {
                VorssaintNoteEditorScreen(existing: nil) { updated in
                    notes = updated
                }
            }
            .presentationBackground { Color.ground }
        }
    }

    private func refresh() async {
        loading = true
        defer { loading = false }
        do {
            let snap = try await link.vorssaintSync()
            notes = snap.notes
            loaded = true
            problem = nil
        } catch {
            problem = error.localizedDescription
        }
    }
}

struct VorssaintNoteEditorScreen: View {
    let existing: VorssaintNote?
    let onSaved: ([VorssaintNote]) -> Void

    @Environment(LinkClient.self) private var link
    @Environment(\.dismiss) private var dismiss
    @State private var name: String
    @State private var text: String
    @State private var saving = false
    @State private var problem: String?
    @State private var confirmingDelete = false

    init(existing: VorssaintNote?, onSaved: @escaping ([VorssaintNote]) -> Void) {
        self.existing = existing
        self.onSaved = onSaved
        _name = State(initialValue: existing?.name ?? "")
        _text = State(initialValue: existing?.text ?? "")
    }

    var body: some View {
        VStack(spacing: 12) {
            if let problem {
                Text(problem)
                    .font(.footnote)
                    .foregroundStyle(Color.removed)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }

            TextField("Note title", text: $name)
                .font(.title3.weight(.semibold))
                .foregroundStyle(Color.ink)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(Color.card, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Color.hairline, lineWidth: 1))

            TextEditor(text: $text)
                .scrollContentBackground(.hidden)
                .font(.system(.body, design: .default))
                .foregroundStyle(Color.ink)
                .padding(10)
                .background(Color.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Color.hairline, lineWidth: 1))
        }
        .padding(16)
        .background(Color.ground.ignoresSafeArea())
        .navigationBarBackButtonHidden(true)
        .toolbar(.hidden, for: .navigationBar)
        .safeAreaInset(edge: .top, spacing: 0) {
            TopBar(title: existing?.name ?? "New Note", back: "Back") { dismiss() } trailing: {
                HStack(spacing: 8) {
                    if existing != nil {
                        Button { confirmingDelete = true } label: {
                            Image(systemName: "trash")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Color.removed)
                                .frame(width: 40, height: 40)
                                .background(Color.raised, in: Circle())
                                .overlay(Circle().strokeBorder(Color.hairline, lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                        .disabled(saving)
                    }
                    Button(action: save) {
                        Text(saving ? "Saving…" : "Save")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .frame(height: 38)
                            .background(Color.accent, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .disabled(saving || name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .alert("Delete this note?", isPresented: $confirmingDelete) {
            Button("Cancel", role: .cancel) {}
            Button("Delete", role: .destructive) { deleteNote() }
        } message: {
            Text("It will be removed from Vorssaint Scratchpad and Markdown notes on \(link.macName).")
        }
    }

    private func save() {
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanName.isEmpty else { return }
        saving = true
        problem = nil
        Task {
            defer { saving = false }
            do {
                let res = try await link.vorssaintSaveNote(id: existing?.id, name: cleanName, previousName: existing?.name, text: text)
                onSaved(res.notes)
                dismiss()
            } catch {
                problem = error.localizedDescription
            }
        }
    }

    private func deleteNote() {
        guard let existing else { return }
        saving = true
        problem = nil
        Task {
            defer { saving = false }
            do {
                let res = try await link.vorssaintDeleteNote(id: existing.id, name: existing.name)
                onSaved(res.notes)
                dismiss()
            } catch {
                problem = error.localizedDescription
            }
        }
    }
}
