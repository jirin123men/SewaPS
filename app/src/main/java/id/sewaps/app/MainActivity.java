package id.sewaps.app;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import android.text.InputType;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

public class MainActivity extends Activity {

    LinearLayout root;
    EditText emailInput, passwordInput;
    TextView title, subtitle, message;
    Button loginButton, registerButton;
    boolean registerMode = false;

    int navy = Color.rgb(15, 23, 42);
    int blue = Color.rgb(37, 99, 235);
    int white = Color.WHITE;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(navy);
        getWindow().setNavigationBarColor(navy);
        showLogin();
    }

    GradientDrawable shape(int color, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(radius);
        return d;
    }

    TextView text(String value, int size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(size);
        t.setTextColor(color);
        if (bold) t.setTypeface(null, Typeface.BOLD);
        return t;
    }

    void showLogin() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);

        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setPadding(28, 35, 28, 30);
        root.setBackgroundColor(navy);

        scroll.addView(root);
        setContentView(scroll);

        TextView logo = text("🎮", 54, white, true);
        logo.setGravity(Gravity.CENTER);
        root.addView(logo);

        title = text("SEWA PS", 30, white, true);
        title.setGravity(Gravity.CENTER);
        title.setLetterSpacing(0.08f);
        root.addView(title);

        subtitle = text("PLAYSTATION RENTAL MANAGEMENT", 11,
                Color.rgb(148, 163, 184), true);
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(
                -1, -2);
        sp.setMargins(0, 5, 0, 35);
        root.addView(subtitle, sp);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(22, 25, 22, 24);
        card.setBackground(shape(Color.rgb(30, 41, 59), 24));
        root.addView(card, new LinearLayout.LayoutParams(-1, -2));

        TextView heading = text("Selamat Datang", 23, white, true);
        card.addView(heading);

        TextView desc = text("Masuk untuk mengelola rental PlayStation",
                13, Color.rgb(203, 213, 225), false);
        LinearLayout.LayoutParams dp = new LinearLayout.LayoutParams(-1, -2);
        dp.setMargins(0, 7, 0, 24);
        card.addView(desc, dp);

        card.addView(text("EMAIL", 11,
                Color.rgb(203, 213, 225), true));

        emailInput = field("Masukkan alamat email",
                InputType.TYPE_CLASS_TEXT |
                InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        card.addView(emailInput, fieldParams());

        TextView passLabel = text("PASSWORD", 11,
                Color.rgb(203, 213, 225), true);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, 17, 0, 0);
        card.addView(passLabel, lp);

        passwordInput = field("Minimal 6 karakter",
                InputType.TYPE_CLASS_TEXT |
                InputType.TYPE_TEXT_VARIATION_PASSWORD);
        card.addView(passwordInput, fieldParams());

        message = text("", 12, Color.rgb(252, 165, 165), false);
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(-1, -2);
        mp.setMargins(0, 12, 0, 0);
        card.addView(message, mp);

        loginButton = new Button(this);
        loginButton.setText("MASUK");
        loginButton.setTextColor(white);
        loginButton.setAllCaps(false);
        loginButton.setTextSize(15);
        loginButton.setTypeface(null, Typeface.BOLD);
        loginButton.setBackground(shape(blue, 16));
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, 54);
        bp.setMargins(0, 22, 0, 10);
        card.addView(loginButton, bp);
        loginButton.setOnClickListener(v -> authenticate(false));

        registerButton = new Button(this);
        registerButton.setText("DAFTAR AKUN BARU");
        registerButton.setTextColor(white);
        registerButton.setAllCaps(false);
        registerButton.setTextSize(14);
        registerButton.setBackground(shape(
                Color.rgb(51, 65, 85), 16));
        card.addView(registerButton, new LinearLayout.LayoutParams(-1, 52));
        registerButton.setOnClickListener(v -> {
            if (!registerMode) {
                registerMode = true;
                loginButton.setText("BUAT AKUN");
                registerButton.setText("KEMBALI KE LOGIN");
                heading.setText("Daftar Akun");
                desc.setText("Buat akun SEWA PS menggunakan email");
                message.setText("");
            } else {
                registerMode = false;
                loginButton.setText("MASUK");
                registerButton.setText("DAFTAR AKUN BARU");
                heading.setText("Selamat Datang");
                desc.setText("Masuk untuk mengelola rental PlayStation");
                message.setText("");
            }
        });

        TextView footer = text("SEWA PS • CLOUD MANAGEMENT",
                10, Color.rgb(100, 116, 139), true);
        footer.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams fp = new LinearLayout.LayoutParams(-1, -2);
        fp.setMargins(0, 30, 0, 0);
        root.addView(footer, fp);
    }

    EditText field(String hint, int inputType) {
        EditText e = new EditText(this);
        e.setSingleLine(true);
        e.setTextSize(14);
        e.setTextColor(white);
        e.setHintTextColor(Color.rgb(148, 163, 184));
        e.setHint(hint);
        e.setInputType(inputType);
        e.setPadding(16, 12, 16, 12);
        e.setBackground(shape(Color.rgb(15, 23, 42), 13));
        return e;
    }

    LinearLayout.LayoutParams fieldParams() {
        LinearLayout.LayoutParams p =
                new LinearLayout.LayoutParams(-1, 52);
        p.setMargins(0, 9, 0, 0);
        return p;
    }

    void authenticate(boolean unused) {
        String email = emailInput.getText().toString().trim();
        String password = passwordInput.getText().toString();

        if (email.isEmpty() || password.isEmpty()) {
            message.setText("Email dan password wajib diisi.");
            return;
        }

        if (password.length() < 6) {
            message.setText("Password minimal 6 karakter.");
            return;
        }

        loginButton.setEnabled(false);
        message.setText("Menghubungkan ke Firebase...");

        try {
            FirebaseAuth auth = FirebaseAuth.getInstance();

            if (registerMode) {
                auth.createUserWithEmailAndPassword(email, password)
                    .addOnCompleteListener(this, task -> {
                        loginButton.setEnabled(true);
                        if (task.isSuccessful()) {
                            onAuthSuccess(task.getResult().getUser());
                        } else {
                            showError(task.getException());
                        }
                    });
            } else {
                auth.signInWithEmailAndPassword(email, password)
                    .addOnCompleteListener(this, task -> {
                        loginButton.setEnabled(true);
                        if (task.isSuccessful()) {
                            onAuthSuccess(task.getResult().getUser());
                        } else {
                            showError(task.getException());
                        }
                    });
            }
        } catch (Exception e) {
            loginButton.setEnabled(true);
            message.setText("Firebase belum dikonfigurasi. Pasang google-services.json terlebih dahulu.");
        }
    }

    void onAuthSuccess(FirebaseUser user) {
        String email = user == null ? "" : user.getEmail();
        new android.app.AlertDialog.Builder(this)
            .setTitle("Berhasil")
            .setMessage("Akun berhasil terhubung: " + email +
                "\n\nTahap dashboard akan dibuat berikutnya.")
            .setPositiveButton("OK", (d, w) -> {})
            .show();
    }

    void showError(Exception e) {
        String error = e == null ? "Terjadi kesalahan." :
                e.getLocalizedMessage();
        message.setText(error);
    }
}
