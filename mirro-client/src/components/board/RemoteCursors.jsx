export function RemoteCursors({ peers, viewport }) {
  if (!peers || peers.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      {peers.map((peer) => {
        if (!peer.cursor) return null;
        const screenX = peer.cursor.x * viewport.scale + viewport.x;
        const screenY = peer.cursor.y * viewport.scale + viewport.y;
        const color = peer.user.color;

        return (
          <div
            key={peer.clientId}
            className="absolute left-0 top-0 transition-transform duration-75 ease-linear will-change-transform"
            style={{
              transform: `translate3d(${screenX}px, ${screenY}px, 0)`,
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              className="drop-shadow-sm"
            >
              <path
                d="M2.5 1.8L15.2 8.2L9.4 10.1L7.3 15.8L2.5 1.8Z"
                fill={color}
                stroke="#ffffff"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className="ml-3 -mt-0.5 inline-block max-w-36 truncate rounded-full px-2 py-0.5 text-[11px] font-medium leading-tight text-white shadow-sm"
              style={{ backgroundColor: color }}
            >
              {peer.user.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
