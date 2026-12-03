import React, { useEffect, useState } from "react";
import { Archive, FolderKanban, Pencil, Plus, Search, Trash2, Save } from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  Textarea,
  useToast,
} from "../components/ui";

export const ProjectsPage: React.FC = () => {
  const { toast } = useToast();
  const [projects, setProjects] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);

  // Create form
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCat, setNewCat] = useState("Embedded Systems");

  // Add component to project
  const [compPn, setCompPn] = useState("");
  const [compRef, setCompRef] = useState("");
  const [compQty, setCompQty] = useState("1");
  const [pcbNotesDraft, setPcbNotesDraft] = useState("");
  const [editingProject, setEditingProject] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCat, setEditCat] = useState("");

  const loadProjects = async () => {
    try {
      const list = await apiRequest<any[]>(
        `/api/projects?q=${encodeURIComponent(search)}&status=${statusFilter}`
      );
      setProjects(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  useEffect(() => {
    loadProjects();
  }, [statusFilter]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    apiRequest<any>(`/api/projects/${selectedId}`)
      .then((d) => {
        setDetail(d);
        setPcbNotesDraft(d.pcb_notes || "");
        setEditName(d.name || "");
        setEditDesc(d.description || "");
        setEditCat(d.category || "");
        setEditingProject(false);
      })
      .catch(() => {});
  }, [selectedId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<any>("/api/projects", {
        method: "POST",
        body: JSON.stringify({ name: newName, description: newDesc, category: newCat }),
      });
      toast("Project created", "success");
      setNewName("");
      setNewDesc("");
      setShowNew(false);
      await loadProjects();
      setSelectedId(created.id);
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const toggleArchive = async (p: any) => {
    const next = p.status === "active" ? "archived" : "active";
    try {
      await apiRequest(`/api/projects/${p.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: next }),
      });
      toast(`Project ${next}`, "info");
      loadProjects();
      if (selectedId === p.id) {
        setDetail((d: any) => (d ? { ...d, status: next } : d));
      }
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const deleteProject = async (id: number) => {
    try {
      await apiRequest(`/api/projects/${id}`, { method: "DELETE" });
      toast("Project deleted", "info");
      if (selectedId === id) setSelectedId(null);
      loadProjects();
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const addComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !compPn.trim()) return;
    try {
      await apiRequest(`/api/projects/${detail.id}/components`, {
        method: "POST",
        body: JSON.stringify({
          part_number: compPn,
          reference_designator: compRef,
          quantity: Number(compQty) || 1,
        }),
      });
      setCompPn("");
      setCompRef("");
      setCompQty("1");
      const updated = await apiRequest(`/api/projects/${detail.id}`);
      setDetail(updated);
      toast("Component added to project", "success");
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const saveNotes = async () => {
    if (!detail) return;
    try {
      await apiRequest(`/api/projects/${detail.id}`, {
        method: "PUT",
        body: JSON.stringify({ pcb_notes: pcbNotesDraft }),
      });
      toast("PCB design notes saved", "success");
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  const saveProjectMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    try {
      await apiRequest(`/api/projects/${detail.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: editName,
          description: editDesc,
          category: editCat,
        }),
      });
      toast("Project updated", "success");
      setEditingProject(false);
      const updated = await apiRequest<any>(`/api/projects/${detail.id}`);
      setDetail(updated);
      loadProjects();
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Engineering Projects</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Organize components, datasheets, calculations, MCU pinouts, PCB notes, and BOM audits per hardware product.
          </p>
        </div>
        <Button onClick={() => setShowNew(!showNew)}>
          <Plus className="h-4 w-4" /> New Project
        </Button>
      </div>

      {showNew && (
        <Card className="border-sky-500/40">
          <CardHeader>
            <CardTitle className="text-sm">Create Hardware Project</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-3">
              <Input
                required
                placeholder="e.g. Mini UPS for WiFi Router"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Input
                placeholder="Category (e.g. Power Electronics, IoT)"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
              />
              <Input
                placeholder="Brief engineering description"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
              <div className="sm:col-span-3 flex gap-2">
                <Button type="submit" size="sm">Create Project</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setShowNew(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadProjects();
          }}
          className="flex gap-2 flex-1 max-w-md"
        >
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
          />
          <Button type="submit" variant="outline" size="md">
            <Search className="h-4 w-4" />
          </Button>
        </form>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </Select>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="No projects found"
          description="Create a project like 'Mini UPS for WiFi Router' or 'Emergency Door Control System' to keep all related designs together."
          action={<Button onClick={() => setShowNew(true)}>Create First Project</Button>}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-2.5">
            {projects.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                  selectedId === p.id ? "border-sky-500 bg-sky-500/10" : "border-border bg-card hover:bg-secondary/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold">{p.name}</div>
                    <div className="text-[11px] text-muted-foreground">{p.category}</div>
                  </div>
                  <Badge tone={p.status === "active" ? "green" : "gray"}>{p.status}</Badge>
                </div>
                {p.description && <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{p.description}</p>}
                <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-muted-foreground">
                  <span>{p.component_count} parts</span> &bull;
                  <span>{p.datasheet_count} datasheets</span> &bull;
                  <span>{p.calculation_count} calcs</span> &bull;
                  <span>{p.bom_count} BOMs</span>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {detail && (
              <>
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle>{detail.name}</CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">{detail.description || detail.category}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => setEditingProject(!editingProject)}>
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => toggleArchive(detail)}>
                          <Archive className="h-3.5 w-3.5" />
                          {detail.status === "active" ? "Archive" : "Unarchive"}
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => deleteProject(detail.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    {editingProject && (
                      <form onSubmit={saveProjectMetadata} className="mt-3 grid gap-2 sm:grid-cols-3 border-t border-border pt-3">
                        <Input required value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Project Name" />
                        <Input value={editCat} onChange={(e) => setEditCat(e.target.value)} placeholder="Category" />
                        <Input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="Description" />
                        <div className="sm:col-span-3 flex gap-2">
                          <Button type="submit" size="sm">Save Changes</Button>
                          <Button type="button" size="sm" variant="outline" onClick={() => setEditingProject(false)}>Cancel</Button>
                        </div>
                      </form>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <div className="text-xs font-semibold mb-1.5">PCB Design Notes</div>
                      <Textarea
                        value={pcbNotesDraft}
                        onChange={(e) => setPcbNotesDraft(e.target.value)}
                        placeholder="Stackup notes, clearance rules, copper weight, power rail constraints..."
                      />
                      <Button size="sm" variant="secondary" onClick={saveNotes} className="mt-2">
                        <Save className="h-3.5 w-3.5" /> Save Notes
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Project Components ({detail.components?.length || 0})</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <form onSubmit={addComponent} className="flex flex-wrap gap-2">
                      <Input
                        placeholder="Part Number (e.g. LM2596S-5.0)"
                        value={compPn}
                        onChange={(e) => setCompPn(e.target.value)}
                        className="flex-1 min-w-[160px]"
                      />
                      <Input
                        placeholder="RefDes (e.g. U1)"
                        value={compRef}
                        onChange={(e) => setCompRef(e.target.value)}
                        className="w-28"
                      />
                      <Input
                        type="number"
                        min={1}
                        value={compQty}
                        onChange={(e) => setCompQty(e.target.value)}
                        className="w-20"
                      />
                      <Button type="submit" size="sm">Add</Button>
                    </form>

                    <div className="space-y-1.5 text-xs">
                      {(detail.components || []).map((c: any) => (
                        <div key={c.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                          <span className="font-mono">
                            <strong>{c.reference_designator || "—"}</strong> &bull; {c.part_number} (Qty: {c.quantity})
                          </span>
                          <button
                            onClick={async () => {
                              await apiRequest(`/api/projects/${detail.id}/components/${c.id}`, { method: "DELETE" });
                              setDetail(await apiRequest(`/api/projects/${detail.id}`));
                            }}
                            className="text-muted-foreground hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <div className="grid gap-4 md:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Saved Calculations ({detail.calculations?.length || 0})</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs">
                      {(detail.calculations || []).map((c: any) => (
                        <div key={c.saved_id} className="rounded-lg border border-border p-2">
                          <div className="font-semibold">{c.label}</div>
                          <div className="font-mono text-[11px] text-muted-foreground truncate">
                            {JSON.stringify(c.outputs)}
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Datasheets, Pin Plans &amp; BOMs</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs">
                      {(detail.datasheets || []).map((d: any) => (
                        <div key={d.id} className="rounded border border-border p-2">
                          Datasheet: <strong>{d.part_number || d.original_filename}</strong>
                        </div>
                      ))}
                      {(detail.pin_assignments || []).map((pa: any) => (
                        <div key={pa.id} className="rounded border border-border p-2">
                          Pin Plan: <strong>{pa.name}</strong>
                        </div>
                      ))}
                      {(detail.boms || []).map((b: any) => (
                        <div key={b.id} className="rounded border border-border p-2">
                          BOM: <strong>{b.filename}</strong> ({b.red_count} RED, {b.orange_count} ORANGE)
                        </div>
                      ))}
                      {(detail.ai_conversations || []).map((cv: any) => (
                        <div key={cv.id} className="rounded border border-border p-2">
                          AI Chat: <strong>{cv.title}</strong> ({cv.context_module})
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
