import AuthShell from "@/components/admin/auth-shell";
import { ResetForm } from "@/components/admin/auth-forms";

export default function ResetPage() {
    return (
        <AuthShell title="নতুন পাসওয়ার্ড দিন" subtitle="একটি শক্ত পাসওয়ার্ড বেছে নিন।">
            {() => <ResetForm />}
        </AuthShell>
    );
}

export const instant = false;
