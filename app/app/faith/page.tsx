// The zakat page lives at /zakat; /faith is kept so old links still work.
import { redirect } from "next/navigation";

export default function Faith() {
  redirect("/zakat");
}
