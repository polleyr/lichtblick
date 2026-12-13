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

// Allow normal rounding in calibration files while rejecting non-rotations.
const ROTATION_TOLERANCE = 1e-4;

function rectificationRotation(rotation: Matrix3 | []): Matrix3 {
  if (rotation.length === 0) {
    return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  }
  const r = rotation;
  const determinant =
    r[0] * (r[4] * r[8] - r[5] * r[7]) -
    r[1] * (r[3] * r[8] - r[5] * r[6]) +
    r[2] * (r[3] * r[7] - r[4] * r[6]);
  let valid = r.every(Number.isFinite) && Math.abs(determinant - 1) <= ROTATION_TOLERANCE;
  for (let i = 0; i < 3; i++) {
    for (let j = i; j < 3; j++) {
      const dot = r[i]! * r[j]! + r[i + 3]! * r[j + 3]! + r[i + 6]! * r[j + 6]!;
      valid &&= Math.abs(dot - (i === j ? 1 : 0)) <= ROTATION_TOLERANCE;
    }
  }
  if (!valid) {
    throw new Error("Invalid CameraInfo.R: expected a finite, proper rotation matrix");
  }
  return r;
}

/**
 * Camera model for rectified pixels expressed in the original optical frame.
 * Stereo translation offsets in P are not supported.
 */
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
    this.rectificationRotation = rectificationRotation(info.R);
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
