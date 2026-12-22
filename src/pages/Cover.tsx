import { ImagePlus, Sparkles } from "lucide-react";
import { RallyCall } from "./RallyIcons";
import "./cover.css";

export function Cover({
  source,
  pending = false,
  loading = "eager",
}: {
  source?: string;
  pending?: boolean;
  loading?: "lazy" | "eager";
}) {
  if (source)
    return (
      <img
        className="rally-cover"
        src={
          source.startsWith("data:") ? source : `/api/community/cover/${source}`
        }
        alt="집회 대표 이미지"
        loading={loading}
      />
    );
  return (
    <div className="cover-empty">
      {pending ? (
        <>
          <Sparkles size={25} />
          등록할 때 AI가 이미지를 만들어요
        </>
      ) : (
        <RallyCall />
      )}
    </div>
  );
}

export async function resizeCover(file: File, maxSide = 1200) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("10MB 이하의 JPG, PNG, WebP 이미지를 선택해 주세요.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap)
    throw Error("이미지를 열지 못했어요. 다른 파일을 선택해 주세요.");
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = canvas.toDataURL("image/jpeg", 0.85);
  if (!data.startsWith("data:image/jpeg;") || data.length > 1900000)
    throw Error("이미지를 줄이지 못했어요. 더 작은 이미지를 선택해 주세요.");
  return data;
}

export function CoverPicker({
  source,
  change,
  disabled,
  restore,
}: {
  source: string;
  change: (file?: File) => void;
  disabled: boolean;
  restore?: () => void;
}) {
  return (
    <section className="cover-picker" aria-label="집회 대표 이미지">
      <strong>대표 이미지</strong>
      {source && (
        <div className="art">
          <Cover source={source} />
        </div>
      )}
      <div className="cover-actions">
        <label className="btn">
          <ImagePlus size={17} />
          {source ? "이미지 변경" : "이미지 올리기"}
          <input
            type="file"
            disabled={disabled}
            accept="image/jpeg,image/png,image/webp"
            onChange={(ev) => {
              const file = ev.currentTarget.files?.[0];
              ev.currentTarget.value = "";
              if (file) change(file);
            }}
          />
        </label>
        {source && (
          <button type="button" disabled={disabled} onClick={() => change()}>
            AI 자동 생성으로 전환
          </button>
        )}
        {restore && (
          <button type="button" disabled={disabled} onClick={restore}>
            기존 이미지 복원
          </button>
        )}
      </div>
      <small>
        {source
          ? "가운데를 기준으로 카드 크기에 맞춰 보여 줘요."
          : "이미지를 올리지 않으면 등록할 때 AI가 집회 주제에 맞는 사진 스타일의 이미지를 만들어요. 생성 시 크레딧이 사용돼요."}{" "}
        JPG, PNG, WebP · 최대 10MB
      </small>
    </section>
  );
}
