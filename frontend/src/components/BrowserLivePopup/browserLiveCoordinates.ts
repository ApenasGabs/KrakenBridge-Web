export interface ClientPointMappingInput {
  clientX: number;
  clientY: number;
  rect: { left: number; top: number; width: number; height: number };
  naturalWidth: number;
  naturalHeight: number;
  deviceWidth: number;
  deviceHeight: number;
}

export interface MappedViewportPoint {
  x: number;
  y: number;
  percentX: number;
  percentY: number;
}

/**
 * Converte um clique/toque sobre um <img> com `object-contain` para as coordenadas reais
 * da viewport do Chrome (descontando faixas de letterbox horizontal ou vertical).
 */
export const mapClientPointToViewport = (
  input: ClientPointMappingInput
): MappedViewportPoint | null => {
  const { clientX, clientY, rect, naturalWidth, naturalHeight, deviceWidth, deviceHeight } = input;
  if (
    rect.width <= 0 ||
    rect.height <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    deviceWidth <= 0 ||
    deviceHeight <= 0
  ) {
    return null;
  }

  const scale = Math.min(rect.width / naturalWidth, rect.height / naturalHeight);
  const renderedWidth = naturalWidth * scale;
  const renderedHeight = naturalHeight * scale;
  const offsetX = (rect.width - renderedWidth) / 2;
  const offsetY = (rect.height - renderedHeight) / 2;

  const localX = clientX - rect.left - offsetX;
  const localY = clientY - rect.top - offsetY;

  if (localX < 0 || localY < 0 || localX > renderedWidth || localY > renderedHeight) {
    return null;
  }

  const ratioX = localX / renderedWidth;
  const ratioY = localY / renderedHeight;

  return {
    x: Math.max(0, Math.min(Math.round(deviceWidth), Math.round(ratioX * deviceWidth))),
    y: Math.max(0, Math.min(Math.round(deviceHeight), Math.round(ratioY * deviceHeight))),
    percentX: ((offsetX + localX) / rect.width) * 100,
    percentY: ((offsetY + localY) / rect.height) * 100
  };
};
