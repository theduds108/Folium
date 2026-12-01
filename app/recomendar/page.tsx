import { Suspense } from "react";
import { FormRecomendar } from "./FormRecomendar";

export default function Recomendar() {
  return (
    <div className="container pagina">
      <Suspense fallback={null}>
        <FormRecomendar />
      </Suspense>
    </div>
  );
}
