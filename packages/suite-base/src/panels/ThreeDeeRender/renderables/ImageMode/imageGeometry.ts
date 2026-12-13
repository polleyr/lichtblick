// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { PinholeCameraModel } from "@lichtblick/den/image";
import { InputImageGeometry } from "@lichtblick/suite-base/panels/ThreeDeeRender/IRenderer";
import {
  CameraInfo,
  Matrix3,
  Vector2,
  Vector3,
} from "@lichtblick/suite-base/panels/ThreeDeeRender/ros";

export function isRectifiedImage(mode: InputImageGeometry, topic: string | undefined): boolean {
  if (mode !== "auto") {
    return mode === "rectified";
  }
  return /(?:^|\/)image_rect(?:_color)?(?:\/(?:compressed|compressedDepth|theora))?$/.test(
    topic ?? "",
  );
}

/** Camera model for rectified pixels expressed in the original optical frame. */
export class RectifiedCameraModel extends PinholeCameraModel {
  public readonly rectificationRotation: Matrix3;

  public constructor(info: CameraInfo) {
    const p = info.P;
    super({
      ...info,
      distortion_model: "plumb_bob",
      D: [],
      K: [p[0]!, p[1]!, p[2]!, p[4]!, p[5]!, p[6]!, p[8]!, p[9]!, p[10]!],
      R: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    });
    this.rectificationRotation = info.R.length === 9 ? info.R : [1, 0, 0, 0, 1, 0, 0, 0, 1];
  }

  public override projectPixelTo3dPlane(out: Vector3, pixel: Readonly<Vector2>): Vector3 {
    super.projectPixelTo3dPlane(out, pixel);
    const { x, y, z } = out;
    const r = this.rectificationRotation;
    // R maps original camera coordinates to rectified coordinates; use its transpose here.
    out.x = r[0] * x + r[3] * y + r[6] * z;
    out.y = r[1] * x + r[4] * y + r[7] * z;
    out.z = r[2] * x + r[5] * y + r[8] * z;
    return out;
  }
}

/** Construct a model without modifying the incoming CameraInfo. */
export function createRectifiedCameraModel(info: CameraInfo): RectifiedCameraModel {
  return new RectifiedCameraModel(info);
}
