// Let the test decide when the provider script has loaded.
export default function Script({ onReady }: { onReady: () => void }) {
  return (
    <button type="button" onClick={onReady}>
      Load identity
    </button>
  );
}
