import { Meter, MeterIndicator, MeterTrack } from "@ui-sdk/react/meter";
import { formatBytes, type Usage } from "@ondify/shared";

/** Space used against the quota, as a thin bar; the figures are written next to it. */
export function UsageMeter({ usage, thick = false }: { usage: Usage; thick?: boolean }) {
  return (
    <Meter
      value={usage.usedBytes}
      max={usage.quotaBytes}
      aria-label="Espace utilisé"
      format={(value) => `${formatBytes(value)} sur ${formatBytes(usage.quotaBytes)}`}
    >
      <MeterTrack className={`usage-track ${thick ? "h-1.5" : "h-1"}`}>
        <MeterIndicator className="usage-fill" />
      </MeterTrack>
    </Meter>
  );
}
