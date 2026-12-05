import { useState } from "react";
import { Image as ImageIcon } from "lucide-react";

export default function ProductThumb({ product, size = "h-11 w-11" }) {
  const [failedImage, setFailedImage] = useState("");
  const { image, name } = product || {};

  return image && image !== failedImage ? (
    <img
      src={image}
      alt={name || "Product"}
      onError={() => setFailedImage(image)}
      className={`${size} shrink-0 rounded-xl border border-line object-cover`}
    />
  ) : (
    <span
      className={`${size} flex shrink-0 items-center justify-center rounded-xl bg-blush text-primary transition-colors group-hover/row:bg-white/20 group-hover/row:text-white`}
    >
      <ImageIcon size={19} />
    </span>
  );
}