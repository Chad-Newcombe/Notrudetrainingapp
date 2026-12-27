/** The empty faceplate shown while the week loads. */
export function InstrumentPlate() {
  return (
    <main className="week-home min-h-[100dvh]" aria-busy="true">
      <div className="instrument"><div className="instrument-plate" /></div>
      <p className="sr-only" role="status">Loading your week…</p>
    </main>
  );
}
