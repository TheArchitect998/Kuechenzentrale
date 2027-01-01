declare const __APP_VERSION__: string;

function VersionAttribution() {
  return (
    <small className="version-attribution">
      v{__APP_VERSION__} · TheArchitect998
    </small>
  );
}

export default VersionAttribution;
