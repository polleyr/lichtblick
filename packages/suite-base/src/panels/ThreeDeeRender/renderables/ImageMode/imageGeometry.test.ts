// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import * as THREE from "three";

import { PinholeCameraModel } from "@lichtblick/den/image";

import { ImageModeCamera } from "./ImageModeCamera";
import { buildCameraInfo } from "./builders/CameraInfoBuilder";
import { createRectifiedCameraModel, isRectifiedImage } from "./imageGeometry";

describe("input image geometry", () => {
  it.each([
    "/camera/image_rect",
    "/camera/image_rect_color",
    "/camera/image_rect_color/compressed",
  ])("should detect a rectified image when the topic is %s", (topic) => {
    // Given a standard rectified topic
    // When automatic detection is used
    const result = isRectifiedImage("auto", topic);
    // Then the image is recognized as rectified
    expect(result).toBe(true);
  });
  it.each([
    "/camera/image_color",
    "/camera/image_rectified",
    "/image_raw",
  ])("should preserve unrectified behavior when the topic is %s", (topic) => {
    // Given a topic without a standard rectified name
    // When automatic detection is used
    const result = isRectifiedImage("auto", topic);
    // Then the image is treated as unrectified
    expect(result).toBe(false);
  });
  it.each([
    ["unrectified", "/image_rect", false],
    ["rectified", "/custom", true],
  ] as const)("should respect the %s override for %s", (mode, topic, expected) => {
    // Given a manual override and a topic that suggests a different geometry
    // When the image geometry is resolved
    const result = isRectifiedImage(mode, topic);
    // Then the override takes precedence
    expect(result).toBe(expected);
  });
  it("should use rectified intrinsics without applying distortion again", () => {
    // Given a calibration with nonzero distortion and different raw and rectified intrinsics
    const info = buildCameraInfo();
    const pixel = { x: 400, y: 302 };
    // When the same pixel is mapped using the two camera models
    const rectified = createRectifiedCameraModel(info).projectPixelTo3dPlane(
      { x: 0, y: 0, z: 0 },
      pixel,
    );
    const raw = new PinholeCameraModel(info).projectPixelTo3dPlane({ x: 0, y: 0, z: 0 }, pixel);
    // Then rectified coordinates use P, and the original model continues to use K and D
    expect(rectified).toEqual({ x: expect.closeTo(0.2), y: expect.closeTo(0.2), z: 1 });
    expect(raw.x).not.toBeCloseTo(rectified.x);
  });
  it("should not modify the incoming calibration", () => {
    // Given a camera calibration
    const info = buildCameraInfo();
    const original = structuredClone(info);
    // When a rectified model is constructed
    createRectifiedCameraModel(info);
    // Then the original calibration remains unchanged
    expect(info).toEqual(original);
  });
  it("should use identity when the rectification rotation is absent", () => {
    // Given a camera calibration without a rectification rotation
    const info = buildCameraInfo();
    info.R = [];
    // When the rectified camera model is constructed
    const model = createRectifiedCameraModel(info);
    // Then pixels are projected in the original camera frame
    expect(model.projectPixelTo3dPlane({ x: 0, y: 0, z: 0 }, { x: 400, y: 302 })).toEqual({
      x: expect.closeTo(0.2),
      y: expect.closeTo(0.2),
      z: 1,
    });
  });
  it.each([
    ["zero", [0, 0, 0, 0, 0, 0, 0, 0, 0]],
    ["reflection", [-1, 0, 0, 0, 1, 0, 0, 0, 1]],
    ["scaling", [2, 0, 0, 0, 1, 0, 0, 0, 1]],
    ["shear", [1, 0.1, 0, 0, 1, 0, 0, 0, 1]],
    ["non-finite", [NaN, 0, 0, 0, 1, 0, 0, 0, 1]],
  ] as const)("should reject a %s matrix as a rectification rotation", (_name, rotation) => {
    // Given a calibration whose R is not a proper rotation
    const info = buildCameraInfo();
    info.R = [...rotation];
    // When the rectified model is constructed, then a useful error is raised
    expect(() => createRectifiedCameraModel(info)).toThrow("Invalid CameraInfo.R");
  });
  it("should accept a rounded rectification rotation", () => {
    // Given a rotation rounded to six decimal places
    const info = buildCameraInfo();
    info.R = [0.988771, 0, 0.149438, 0, 1, 0, -0.149438, 0, 0.988771];
    // When the rectified model is constructed
    const model = createRectifiedCameraModel(info);
    // Then the calibrated rotation is retained
    expect(model.rectificationRotation).toEqual(info.R);
  });
  it("should align image pixels and 3D points when rectification has a rotation", () => {
    // Given a camera with a non-identity rectification rotation
    const info = buildCameraInfo();
    const angle = 0.15;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    info.R = [c, 0, s, 0, 1, 0, -s, 0, c];
    const model = createRectifiedCameraModel(info);
    const camera = new ImageModeCamera();
    camera.setCanvasSize(info.width, info.height);
    camera.setRotation(0);
    camera.updateCamera(model);
    camera.updateMatrixWorld();
    const point = new THREE.Vector3(1, 0.4, 5);
    const rectifiedX = c * point.x + s * point.z;
    const rectifiedZ = -s * point.x + c * point.z;
    const pixel = {
      x: (info.P[0]! * rectifiedX) / rectifiedZ + info.P[2]!,
      y: (info.P[5]! * point.y) / rectifiedZ + info.P[6]!,
    };
    // When the scene point and corresponding image pixel are projected to the viewport
    const sceneNdc = point.clone().project(camera);
    const ray = model.projectPixelTo3dPlane({ x: 0, y: 0, z: 0 }, pixel);
    const imageNdc = new THREE.Vector3(ray.x, ray.y, ray.z).project(camera);
    // Then both land at the pixel predicted by P * R
    expect(sceneNdc.x).toBeCloseTo((2 * pixel.x) / info.width - 1);
    expect(sceneNdc.y).toBeCloseTo(1 - (2 * pixel.y) / info.height);
    expect(imageNdc.x).toBeCloseTo(sceneNdc.x);
    expect(imageNdc.y).toBeCloseTo(sceneNdc.y);
  });
});
