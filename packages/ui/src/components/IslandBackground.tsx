export function IslandBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#090A0F]"
    >
      {/* Nahtloser Cinema-Schwarz-Anthrazit-Grundverlauf */}
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(160deg, #090A0F 0%, #0D0F18 54%, #11131D 100%)',
        }}
      />

      {/* Sanftes Cinema-Rot Top-Ambient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 72% 48% at 22% 8%, rgba(229, 9, 20, 0.13) 0%, rgba(229, 9, 20, 0.045) 42%, transparent 72%)',
        }}
      />

      {/* Kühler Indigo-Schimmer unten rechts */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 86% 86%, rgba(99, 102, 241, 0.11) 0%, rgba(79, 70, 229, 0.035) 38%, transparent 70%)',
        }}
      />
    </div>
  );
}
