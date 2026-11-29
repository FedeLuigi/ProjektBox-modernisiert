export function IslandBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#0B1120]"
    >
      {/* Nahtloser Obsidian-Studio-Grundverlauf */}
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(135deg, #0B1120 0%, #111A2E 52%, #090E1A 100%)',
        }}
      />

      {/* Weiches warmes Studio-Lichtfeld oben links (Bernstein 12%) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 14% 16%, rgba(245, 158, 11, 0.12) 0%, rgba(245, 158, 11, 0.04) 34%, transparent 66%)',
        }}
      />

      {/* Weiches kühles Studio-Lichtfeld unten rechts (Cobalt/Cyan 10%) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 86% 84%, rgba(56, 189, 248, 0.10) 0%, rgba(56, 189, 248, 0.03) 36%, transparent 68%)',
        }}
      />

      {/* Ultrafeines optisches Studio-Punkt-Raster ohne Kanten oder Rahmen */}
      <div
        className="absolute inset-0 opacity-60"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(226, 232, 240, 0.11) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 85% 80% at 50% 48%, #000 32%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 85% 80% at 50% 48%, #000 32%, transparent 100%)',
        }}
      />
    </div>
  );
}
