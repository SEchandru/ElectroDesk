import React, { useEffect, useState } from "react";
import { Bookmark, ExternalLink, Trash2 } from "lucide-react";
import { apiRequest } from "../lib/api";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, useToast } from "../components/ui";

export const SavedComponentsPage: React.FC = () => {
  const { toast } = useToast();
  const [items, setItems] = useState<any[]>([]);

  const load = () => {
    apiRequest<any[]>("/api/saved-components")
      .then(setItems)
      .catch((err) => toast(err.message, "error"));
  };

  useEffect(() => {
    load();
  }, []);

  const remove = async (id: number) => {
    try {
      await apiRequest(`/api/saved-components/${id}`, { method: "DELETE" });
      toast("Removed from library", "info");
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err: any) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Saved Components Library</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Frequently used microcontrollers, regulators, MOSFETs, and sensors saved across your projects.
        </p>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="h-6 w-6" />}
          title="No saved components yet"
          description="Search components in the Component Finder and click 'Save Component' to build your personal reference library."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <Card key={it.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="font-mono text-base">{it.part_number}</CardTitle>
                    <p className="text-xs text-muted-foreground">{it.manufacturer}</p>
                  </div>
                  <button onClick={() => remove(it.id)} className="text-muted-foreground hover:text-rose-400">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex gap-1.5">
                  {it.category && <Badge tone="blue">{it.category}</Badge>}
                  {it.package && <Badge>{it.package}</Badge>}
                </div>
                {it.datasheet_url && (
                  <a
                    href={it.datasheet_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                  >
                    Official Datasheet <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
