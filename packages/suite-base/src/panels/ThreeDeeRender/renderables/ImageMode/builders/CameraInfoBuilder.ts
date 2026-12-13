// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { CameraInfo } from "@lichtblick/suite-base/panels/ThreeDeeRender/ros";

export function buildCameraInfo(): CameraInfo {
  return {
    header: { frame_id: "camera", stamp: { sec: 0, nsec: 0 } },
    width: 640,
    height: 480,
    distortion_model: "plumb_bob",
    D: [0.3, -0.1, 0.01, 0.01, 0],
    K: [400, 0, 320, 0, 400, 240, 0, 0, 1],
    R: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    P: [500, 0, 300, 0, 0, 510, 200, 0, 0, 0, 1, 0],
    binning_x: 0,
    binning_y: 0,
    roi: { x_offset: 0, y_offset: 0, width: 0, height: 0, do_rectify: false },
  };
}
