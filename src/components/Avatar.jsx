import React, { useEffect, useState } from "react";
import { loadAvatar } from "../telegram.js";
import { colorFor, initials } from "../utils.js";

export default function Avatar({ entity, title, size = 48 }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let alive = true;
    if (entity) loadAvatar(entity).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [entity?.id?.toString()]);

  const style = { width: size, height: size, fontSize: size * 0.38 };
  if (src) return <img className="avatar" style={style} src={src} alt="" />;
  return (
    <div className="avatar" style={{ ...style, background: colorFor(entity?.id) }}>
      {initials(title)}
    </div>
  );
}
