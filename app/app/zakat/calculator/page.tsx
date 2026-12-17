// The calculator is a tab of the zakat page now; old links land on it.
"use client";
import { useEffect } from "react";

export default function OldCalculator() {
  useEffect(() => {
    window.location.replace("/zakat#calculator");
  }, []);
  return null;
}
