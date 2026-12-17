import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import {
  Panel,
  RevisionPill,
  StatusBadge,
  leadTimeLabel,
  type Tone,
} from "@/components/partdna/bits";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePartDna } from "@/state/partdna-store";

const searchSchema = z.object({ tab: z.string().optional() });

export const Route = createFileRoute("/registry")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Asset & Part Registry — PartDNA AI" },
      {
        name: "description",
        content:
          "Browse the simulated facilities, assets and candidate drive modules PartDNA reasons over.",
      },
      { property: "og:title", content: "Asset & Part Registry — PartDNA AI" },
      {
        property: "og:description",
        content: "Simulated assets and candidate drive modules with their rated specs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RegistryPage,
});

function lifecycleTone(lifecycle: string): Tone {
  if (lifecycle.startsWith("Active")) return lifecycle === "Active" ? "success" : "cyan";
  if (lifecycle === "Pre-release") return "memory";
  if (lifecycle === "End of Life") return "danger";
  return "warning";
}

const mono = "font-mono text-[13px]";

function RegistryPage() {
  const { assets, parts, facilities } = usePartDna();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab = search.tab === "parts" ? "parts" : "assets";

  return (
    <Tabs
      value={tab}
      onValueChange={(value) =>
        void navigate({
          to: ".",
          replace: true,
          search: (prev) => ({ ...prev, tab: value === "parts" ? "parts" : undefined }),
        })
      }
      className="mx-auto max-w-6xl"
    >
      <TabsList>
        <TabsTrigger value="assets">Simulated Assets ({assets.length})</TabsTrigger>
        <TabsTrigger value="parts">Candidate Drive Modules ({parts.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="assets">
        <Panel className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Facility</TableHead>
                <TableHead>Obsolete Part</TableHead>
                <TableHead>Duty Cycle</TableHead>
                <TableHead className="text-right">Typical Temp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assets.map((asset) => (
                <TableRow key={asset.id}>
                  <TableCell className={`${mono} font-semibold`}>{asset.id}</TableCell>
                  <TableCell className="font-medium">{asset.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {facilities.find((f) => f.id === asset.facilityId)?.label}
                  </TableCell>
                  <TableCell className={mono}>{asset.obsoletePartId}</TableCell>
                  <TableCell>{asset.dutyCycle}</TableCell>
                  <TableCell className={`${mono} text-right`}>{asset.ambientTempC}°C</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </TabsContent>

      <TabsContent value="parts">
        <Panel className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Part ID</TableHead>
                <TableHead>Revision</TableHead>
                <TableHead>Manufacturer</TableHead>
                <TableHead>Voltage</TableHead>
                <TableHead className="text-right">Max Temp</TableHead>
                <TableHead className="text-right">Torque</TableHead>
                <TableHead className="text-right">Lead Time</TableHead>
                <TableHead>Lifecycle Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {parts.map((part) => (
                <TableRow key={part.key}>
                  <TableCell className={`${mono} font-semibold`}>{part.id}</TableCell>
                  <TableCell>
                    <RevisionPill revision={part.revision} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{part.manufacturer}</TableCell>
                  <TableCell className={mono}>{part.voltage}</TableCell>
                  <TableCell className={`${mono} text-right`}>{part.maxTempC}°C</TableCell>
                  <TableCell className={`${mono} text-right`}>{part.torqueNm} Nm</TableCell>
                  <TableCell className={`${mono} text-right`}>{leadTimeLabel(part)}</TableCell>
                  <TableCell>
                    <StatusBadge tone={lifecycleTone(part.lifecycle)}>{part.lifecycle}</StatusBadge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </TabsContent>
    </Tabs>
  );
}
