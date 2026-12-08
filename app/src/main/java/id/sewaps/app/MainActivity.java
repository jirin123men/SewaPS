package id.sewaps.app;

import android.app.*;
import android.os.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.content.*;
import android.view.*;
import android.widget.*;
import android.text.InputType;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.firestore.*;

import java.text.SimpleDateFormat;
import java.util.*;

public class MainActivity extends Activity {

    int bg = Color.rgb(10,14,28);
    int panel = Color.rgb(22,29,49);
    int panel2 = Color.rgb(30,40,65);
    int cyan = Color.rgb(0,220,255);
    int purple = Color.rgb(142,92,255);
    int green = Color.rgb(40,220,150);
    int white = Color.WHITE;
    int muted = Color.rgb(155,169,195);

    LinearLayout root, body;
    String currentPage = "Home";

    EditText emailInput, passwordInput;
    boolean registerMode = false;

    FirebaseAuth auth;
    FirebaseFirestore firestore;
    CollectionReference account;
    CollectionReference unitsRef;
    CollectionReference rentalsRef;
    CollectionReference customersRef;
    CollectionReference transactionsRef;

    GradientDrawable shape(int color, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(radius);
        return d;
    }

    GradientDrawable outline(int color, int stroke, int radius) {
        GradientDrawable d = shape(color, radius);
        d.setStroke(1, stroke);
        return d;
    }

    TextView txt(String s, int size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(color);
        if (bold) t.setTypeface(null, Typeface.BOLD);
        return t;
    }

    LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    LinearLayout row() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    LinearLayout.LayoutParams lp(int w, int h) {
        return new LinearLayout.LayoutParams(w,h);
    }

    void gap(LinearLayout l,int h) {
        View v = new View(this);
        l.addView(v,lp(1,h));
    }

    TextView button(String label,int color) {
        TextView b = txt(label,14,white,true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(14,13,14,13);
        b.setBackground(shape(color,14));
        return b;
    }

    EditText input(String hint,int type) {
        EditText e = new EditText(this);
        e.setSingleLine(true);
        e.setTextSize(14);
        e.setTextColor(white);
        e.setHintTextColor(muted);
        e.setHint(hint);
        e.setInputType(type);
        e.setPadding(15,10,15,10);
        e.setBackground(shape(panel2,12));
        return e;
    }

    @Override
    public void onCreate(Bundle b) {
        super.onCreate(b);

        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);

        auth = FirebaseAuth.getInstance();
        firestore = FirebaseFirestore.getInstance();

        FirebaseUser user = auth.getCurrentUser();

        if(user == null) {
            showLogin();
        } else {
            checkProfile(user);
        }
    }

    void showLogin() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);

        LinearLayout page = column();
        page.setGravity(Gravity.CENTER);
        page.setPadding(26,35,26,35);
        page.setBackgroundColor(bg);

        scroll.addView(page);
        setContentView(scroll);

        TextView logo = txt("🎮",58,white,true);
        logo.setGravity(Gravity.CENTER);
        page.addView(logo);

        TextView title = txt("SEWA PS",32,white,true);
        title.setGravity(Gravity.CENTER);
        page.addView(title);

        TextView sub = txt("ULTIMATE RENTAL MANAGEMENT",11,cyan,true);
        sub.setGravity(Gravity.CENTER);
        page.addView(sub);

        gap(page,30);

        LinearLayout card = column();
        card.setPadding(22,22,22,22);
        card.setBackground(outline(panel,Color.rgb(48,65,100),22));
        page.addView(card,lp(-1,-2));

        card.addView(txt("Selamat Datang",23,white,true));
        gap(card,5);

        card.addView(txt(
            "Masuk untuk mengelola bisnis rental PlayStation.",
            13,muted,false
        ));

        gap(card,22);

        card.addView(txt("EMAIL",11,cyan,true));
        emailInput = input(
            "Alamat email",
            InputType.TYPE_CLASS_TEXT |
            InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        );
        card.addView(emailInput,lp(-1,52));

        gap(card,14);

        card.addView(txt("PASSWORD",11,cyan,true));
        passwordInput = input(
            "Minimal 6 karakter",
            InputType.TYPE_CLASS_TEXT |
            InputType.TYPE_TEXT_VARIATION_PASSWORD
        );
        card.addView(passwordInput,lp(-1,52));

        gap(card,18);

        TextView login = button(
            registerMode ? "BUAT AKUN" : "MASUK",
            0xff315dff
        );
        card.addView(login,lp(-1,52));
        login.setOnClickListener(v -> authUser());

        gap(card,10);

        TextView toggle = button(
            registerMode ? "KEMBALI KE LOGIN" : "DAFTAR AKUN",
            panel2
        );
        card.addView(toggle,lp(-1,48));

        toggle.setOnClickListener(v -> {
            registerMode = !registerMode;
            showLogin();
        });

        gap(page,22);
        page.addView(txt(
            "SEWA PS  •  GAMING RENTAL SYSTEM",
            10,muted,true
        ));
    }

    void authUser() {
        String email = emailInput.getText().toString().trim();
        String pass = passwordInput.getText().toString();

        if(email.isEmpty() || pass.length() < 6) {
            toast("Isi email dan password minimal 6 karakter.");
            return;
        }

        if(registerMode) {
            auth.createUserWithEmailAndPassword(email,pass)
                .addOnCompleteListener(this,task -> {
                    if(!task.isSuccessful()) {
                        toast(task.getException() == null
                            ? "Pendaftaran gagal"
                            : task.getException().getLocalizedMessage());
                        return;
                    }

                    FirebaseUser user = auth.getCurrentUser();

                    if(user == null) {
                        toast("Akun tidak ditemukan.");
                        return;
                    }

                    Map<String,Object> profile = new HashMap<>();
                    profile.put("email",user.getEmail());
                    profile.put("name",email.split("@")[0]);
                    profile.put("role","staff");
                    profile.put("active",true);
                    profile.put("createdAt",
                        FieldValue.serverTimestamp());

                    firestore.collection("users")
                        .document(user.getUid())
                        .set(profile)
                        .addOnSuccessListener(v -> {
                            toast("Akun berhasil dibuat.");
                            showDashboard();
                        })
                        .addOnFailureListener(e -> {
                            auth.signOut();
                            toast("Profil gagal disimpan: "
                                + e.getLocalizedMessage());
                            showLogin();
                        });
                });
        } else {
            auth.signInWithEmailAndPassword(email,pass)
                .addOnCompleteListener(this,task -> {
                    if(!task.isSuccessful()) {
                        toast(task.getException() == null
                            ? "Login gagal"
                            : task.getException().getLocalizedMessage());
                        return;
                    }

                    FirebaseUser user = auth.getCurrentUser();

                    if(user == null) {
                        auth.signOut();
                        toast("Data akun tidak ditemukan.");
                        return;
                    }

                    checkProfile(user);
                });
        }
    }

    void checkProfile(FirebaseUser user) {
        firestore.collection("users")
            .document(user.getUid())
            .get()
            .addOnSuccessListener(doc -> {
                if(!doc.exists()
                    || !Boolean.TRUE.equals(doc.getBoolean("active"))) {
                    auth.signOut();
                    toast("Profil tidak ditemukan atau akun dinonaktifkan.");
                    showLogin();
                    return;
                }

                showDashboard();
            })
            .addOnFailureListener(e -> {
                auth.signOut();
                toast("Gagal memeriksa profil: "
                    + e.getLocalizedMessage());
                showLogin();
            });
    }

    void initFirestore() {
        FirebaseUser user = auth.getCurrentUser();

        if(user == null) {
            showLogin();
            return;
        }

        account = firestore.collection("users")
            .document(user.getUid()).collection("unused");

        DocumentReference userDoc = firestore.collection("users")
            .document(user.getUid());

        unitsRef = userDoc.collection("units");
        rentalsRef = userDoc.collection("rentals");
        customersRef = userDoc.collection("customers");
        transactionsRef = userDoc.collection("transactions");
    }

    void showDashboard() {
        if(auth.getCurrentUser() == null) {
            showLogin();
            return;
        }

        initFirestore();

        if(unitsRef == null) return;

        currentPage = "Home";
        buildShell();
        dashboard();
    }

    void buildShell() {
        root = column();
        root.setBackgroundColor(bg);
        setContentView(root);

        LinearLayout header = row();
        header.setPadding(20,17,20,15);

        TextView brand = txt("🎮 SEWA PS",21,white,true);
        header.addView(
            brand,
            new LinearLayout.LayoutParams(0,-2,1)
        );

        TextView status = txt("● SYSTEM ONLINE",10,green,true);
        header.addView(status);

        status.setOnClickListener(v ->
            new AlertDialog.Builder(this)
                .setMessage("Keluar dari akun SEWA PS?")
                .setNegativeButton("Batal",null)
                .setPositiveButton("Keluar",(d,w) -> {
                    auth.signOut();
                    showLogin();
                }).show()
        );

        root.addView(header);

        ScrollView scroll = new ScrollView(this);
        body = column();
        body.setPadding(18,8,18,22);
        scroll.addView(body);

        root.addView(
            scroll,
            new LinearLayout.LayoutParams(-1,0,1)
        );

        LinearLayout nav = row();
        nav.setPadding(5,8,5,8);
        nav.setBackgroundColor(panel);

        String[] names = {
            "Home","Unit","Sewa","Kembali","Riwayat"
        };

        String[] icons = {"⌂","▣","＋","↩","▤"};

        for(int i=0;i<names.length;i++) {
            final String name = names[i];

            LinearLayout item = column();
            item.setGravity(Gravity.CENTER);

            int color = currentPage.equals(name) ? cyan : muted;

            TextView ic = txt(icons[i],20,color,true);
            ic.setGravity(Gravity.CENTER);

            TextView label = txt(name,10,color,true);
            label.setGravity(Gravity.CENTER);

            item.addView(ic);
            item.addView(label);

            nav.addView(
                item,
                new LinearLayout.LayoutParams(0,-2,1)
            );

            item.setOnClickListener(v -> navigate(name));
        }

        root.addView(nav);
    }

    void navigate(String page) {
        currentPage = page;
        buildShell();

        switch(page) {
            case "Home": dashboard(); break;
            case "Unit": unitsPage(); break;
            case "Sewa": rentPage(); break;
            case "Kembali": returnPage(); break;
            case "Riwayat": historyPage(); break;
        }
    }

    void heading(String title,String sub) {
        body.addView(txt(title,24,white,true));
        gap(body,5);
        body.addView(txt(sub,12,muted,false));
        gap(body,18);
    }

    void card(LinearLayout parent,View child) {
        LinearLayout box = column();
        box.setPadding(16,15,16,15);
        box.setBackground(outline(panel,0xff293956,18));
        box.addView(child);
        parent.addView(box,lp(-1,-2));
    }

    LinearLayout stat(String label,TextView value,int color) {
        LinearLayout box = column();
        box.setPadding(12,14,8,14);
        box.setBackground(outline(panel,color,15));
        box.addView(txt(label,9,muted,true));
        gap(box,8);
        box.addView(value);
        return box;
    }

    void dashboard() {
        heading("Dashboard","Ringkasan operasional rental kamu");

        LinearLayout hero = column();
        hero.setPadding(20,20,20,20);
        hero.setBackground(new GradientDrawable(
            GradientDrawable.Orientation.TL_BR,
            new int[]{0xff253b80,0xff6339a8}
        ));

        hero.addView(txt(
            "WELCOME TO YOUR GAMING BUSINESS",
            10,0xffd9e5ff,true
        ));

        gap(hero,8);

        hero.addView(txt(
            "Main lebih mudah.\nRental lebih terkontrol.",
            23,white,true
        ));

        gap(hero,8);

        hero.addView(txt(
            "Kelola unit, pelanggan, dan transaksi dari satu aplikasi.",
            12,0xffe0e7ff,false
        ));

        body.addView(hero,lp(-1,-2));
        gap(body,18);

        TextView total = txt("...",24,cyan,true);
        TextView ready = txt("...",24,green,true);
        TextView active = txt("...",24,purple,true);

        LinearLayout stats = row();

        stats.addView(
            stat("TOTAL UNIT",total,cyan),
            new LinearLayout.LayoutParams(0,-2,1)
        );

        stats.addView(
            stat("TERSEDIA",ready,green),
            new LinearLayout.LayoutParams(0,-2,1)
        );

        stats.addView(
            stat("DISEWA",active,purple),
            new LinearLayout.LayoutParams(0,-2,1)
        );

        body.addView(stats);
        gap(body,12);

        LinearLayout incomeCard = column();
        TextView income = txt("Memuat...",25,green,true);

        incomeCard.addView(txt(
            "TOTAL PENDAPATAN TERCATAT",
            11,muted,true
        ));

        gap(incomeCard,7);
        incomeCard.addView(income);
        card(body,incomeCard);

        unitsRef.get().addOnSuccessListener(s -> {
            total.setText(String.valueOf(s.size()));

            int countReady = 0;
            for(DocumentSnapshot d:s.getDocuments()) {
                if("TERSEDIA".equals(d.getString("status"))) {
                    countReady++;
                }
            }

            ready.setText(String.valueOf(countReady));
        }).addOnFailureListener(e -> toast(e.getLocalizedMessage()));

        rentalsRef.whereEqualTo("status","AKTIF")
            .get()
            .addOnSuccessListener(s ->
                active.setText(String.valueOf(s.size()))
            );

        rentalsRef.whereEqualTo("status","SELESAI")
            .get()
            .addOnSuccessListener(s -> {
                long sum = 0;
                for(DocumentSnapshot d:s.getDocuments()) {
                    Long n = d.getLong("total");
                    if(n != null) sum += n;
                }
                income.setText(rupiah(sum));
            });

        gap(body,20);
        body.addView(txt("QUICK ACCESS",13,cyan,true));
        gap(body,10);

        quick("▣","Kelola Unit",
            "Tambah dan atur konsol PlayStation",
            () -> navigate("Unit"));

        quick("＋","Mulai Penyewaan",
            "Catat pelanggan dan durasi sewa",
            () -> navigate("Sewa"));

        quick("↩","Pengembalian",
            "Selesaikan transaksi yang aktif",
            () -> navigate("Kembali"));

        quick("▤","Riwayat Transaksi",
            "Lihat transaksi yang sudah selesai",
            () -> navigate("Riwayat"));
    }

    void quick(
        String icon,String title,String desc,Runnable action
    ) {
        LinearLayout r = row();
        r.setPadding(15,13,15,13);
        r.setBackground(shape(panel,15));

        TextView i = txt(icon,25,cyan,true);
        r.addView(i,lp(42,-2));

        LinearLayout texts = column();
        texts.addView(txt(title,14,white,true));
        texts.addView(txt(desc,11,muted,false));

        r.addView(
            texts,
            new LinearLayout.LayoutParams(0,-2,1)
        );

        r.addView(txt("›",25,cyan,true));

        LinearLayout.LayoutParams p = lp(-1,-2);
        p.bottomMargin = 9;

        body.addView(r,p);
        r.setOnClickListener(v -> action.run());
    }

    void unitsPage() {
        heading(
            "Unit PlayStation",
            "Daftar konsol dan status ketersediaan"
        );

        TextView add = button("+ TAMBAH UNIT",0xff315dff);
        body.addView(add,lp(-1,49));
        add.setOnClickListener(v -> addUnitDialog());

        gap(body,14);

        unitsRef.orderBy(
            "createdAt",Query.Direction.DESCENDING
        ).get().addOnSuccessListener(snapshot -> {

            if(snapshot.isEmpty()) {
                body.addView(txt(
                    "Belum ada unit. Tambahkan unit pertama.",
                    14,muted,false
                ));
                return;
            }

            for(DocumentSnapshot d:snapshot.getDocuments()) {
                String id = d.getId();
                String nama = d.getString("nama");
                String tipe = d.getString("tipe");
                String status = d.getString("status");
                Long tarifValue = d.getLong("tarif");

                int tarif = tarifValue == null
                    ? 0 : tarifValue.intValue();

                LinearLayout box = column();
                box.setPadding(15,14,15,14);
                box.setBackground(shape(panel,16));

                LinearLayout r = row();
                r.addView(txt("🎮",25,cyan,true),lp(42,-2));

                LinearLayout info = column();
                info.addView(txt(
                    nama == null ? "-" : nama,
                    15,white,true
                ));

                info.addView(txt(
                    (tipe == null ? "-" : tipe)
                    +"  •  "+rupiah(tarif)+"/jam",
                    11,muted,false
                ));

                r.addView(
                    info,
                    new LinearLayout.LayoutParams(0,-2,1)
                );

                int statusColor = "TERSEDIA".equals(status)
                    ? green : 0xffffb45c;

                r.addView(txt(
                    status == null ? "-" : status,
                    10,statusColor,true
                ));

                box.addView(r);

                TextView del = txt(
                    "Hapus unit",11,0xffff7777,true
                );
                del.setGravity(Gravity.RIGHT);

                LinearLayout.LayoutParams dp = lp(-1,-2);
                dp.topMargin = 10;
                box.addView(del,dp);

                del.setOnClickListener(v ->
                    new AlertDialog.Builder(this)
                        .setMessage("Hapus unit "+nama+"?")
                        .setNegativeButton("Batal",null)
                        .setPositiveButton("Hapus",(dialog,w) ->
                            unitsRef.document(id).delete()
                                .addOnSuccessListener(x -> {
                                    toast("Unit berhasil dihapus.");
                                    navigate("Unit");
                                })
                                .addOnFailureListener(e ->
                                    toast(e.getLocalizedMessage()))
                        ).show()
                );

                LinearLayout.LayoutParams p = lp(-1,-2);
                p.bottomMargin = 10;
                body.addView(box,p);
            }

        }).addOnFailureListener(e ->
            toast("Gagal memuat unit: "+e.getLocalizedMessage())
        );
    }

    void addUnitDialog() {
        LinearLayout form = column();
        form.setPadding(20,5,20,5);

        EditText nama = input("Nama unit, contoh PS5 Ruang 1",1);
        EditText tipe = input("Tipe: PS3 / PS4 / PS5",1);
        EditText tarif = input("Tarif per jam (angka)",2);

        form.addView(nama,lp(-1,50));
        gap(form,8);
        form.addView(tipe,lp(-1,50));
        gap(form,8);
        form.addView(tarif,lp(-1,50));

        new AlertDialog.Builder(this)
            .setTitle("Tambah Unit")
            .setView(form)
            .setNegativeButton("Batal",null)
            .setPositiveButton("Simpan",(d,w) -> {

                String n = nama.getText().toString().trim();
                String t = tipe.getText().toString().trim();
                String price = tarif.getText().toString().trim();

                if(n.isEmpty() || t.isEmpty() || price.isEmpty()) {
                    toast("Lengkapi data unit.");
                    return;
                }

                try {
                    int amount = Integer.parseInt(price);

                    if(amount <= 0) {
                        toast("Tarif harus lebih dari nol.");
                        return;
                    }

                    Map<String,Object> data = new HashMap<>();
                    data.put("nama",n);
                    data.put("tipe",t.toUpperCase(Locale.ROOT));
                    data.put("tarif",amount);
                    data.put("status","TERSEDIA");
                    data.put("createdAt",FieldValue.serverTimestamp());

                    unitsRef.add(data)
                        .addOnSuccessListener(ref -> {
                            toast("Unit berhasil ditambahkan.");
                            navigate("Unit");
                        })
                        .addOnFailureListener(e ->
                            toast(e.getLocalizedMessage()));

                } catch(NumberFormatException e) {
                    toast("Tarif harus berupa angka.");
                }

            }).show();
    }

    void rentPage() {
        heading(
            "Mulai Penyewaan",
            "Pilih unit yang tersedia untuk pelanggan"
        );

        unitsRef.whereEqualTo("status","TERSEDIA")
            .get()
            .addOnSuccessListener(snapshot -> {

                if(snapshot.isEmpty()) {
                    body.addView(txt(
                        "Belum ada unit tersedia. Tambahkan unit terlebih dahulu.",
                        14,muted,false
                    ));
                    return;
                }

                for(DocumentSnapshot d:snapshot.getDocuments()) {
                    String id = d.getId();
                    String nama = d.getString("nama");
                    String tipe = d.getString("tipe");
                    Long price = d.getLong("tarif");

                    int tarif = price == null ? 0 : price.intValue();

                    LinearLayout box = column();
                    box.setPadding(16,16,16,16);
                    box.setBackground(shape(panel,16));

                    box.addView(txt(
                        "🎮 "+nama,17,white,true
                    ));

                    gap(box,5);

                    box.addView(txt(
                        tipe+"  •  "+rupiah(tarif)+"/jam",
                        12,muted,false
                    ));

                    gap(box,12);

                    TextView choose = button(
                        "SEWA UNIT INI",0xff315dff
                    );

                    box.addView(choose,lp(-1,45));

                    choose.setOnClickListener(v ->
                        rentalDialog(id,nama,tarif)
                    );

                    LinearLayout.LayoutParams p = lp(-1,-2);
                    p.bottomMargin = 12;
                    body.addView(box,p);
                }

            }).addOnFailureListener(e ->
                toast(e.getLocalizedMessage())
            );
    }

    void rentalDialog(String unitId,String unit,int tarif) {
        LinearLayout form = column();
        form.setPadding(18,4,18,4);

        EditText customer = input("Nama pelanggan",1);
        EditText hours = input("Durasi sewa (jam)",2);

        form.addView(txt("UNIT: "+unit,13,cyan,true));
        gap(form,10);
        form.addView(customer,lp(-1,50));
        gap(form,8);
        form.addView(hours,lp(-1,50));

        new AlertDialog.Builder(this)
            .setTitle("Form Penyewaan")
            .setView(form)
            .setNegativeButton("Batal",null)
            .setPositiveButton("Mulai Sewa",(d,w) -> {

                String n = customer.getText().toString().trim();
                String h = hours.getText().toString().trim();

                if(n.isEmpty() || h.isEmpty()) {
                    toast("Nama dan durasi wajib diisi.");
                    return;
                }

                try {
                    int dur = Integer.parseInt(h);

                    if(dur <= 0 || tarif <= 0) {
                        toast("Durasi dan tarif harus lebih dari nol.");
                        return;
                    }

                    long total = (long)dur * tarif;

                    DocumentReference unitDoc =
                        unitsRef.document(unitId);

                    DocumentReference rentalDoc =
                        rentalsRef.document();

                    DocumentReference customerDoc =
                        customersRef.document();

                    Map<String,Object> rental = new HashMap<>();
                    rental.put("unitId",unitId);
                    rental.put("unitName",unit);
                    rental.put("pelanggan",n);
                    rental.put("customerId",customerDoc.getId());
                    rental.put("durasi",dur);
                    rental.put("tarif",tarif);
                    rental.put("total",total);
                    rental.put("mulai",now());
                    rental.put("status","AKTIF");
                    rental.put("createdAt",FieldValue.serverTimestamp());

                    Map<String,Object> customerData = new HashMap<>();
                    customerData.put("nama",n);
                    customerData.put("createdAt",FieldValue.serverTimestamp());

                    firestore.runTransaction(transaction -> {
                        DocumentSnapshot unitSnapshot =
                            transaction.get(unitDoc);

                        if(!unitSnapshot.exists()
                            || !"TERSEDIA".equals(
                                unitSnapshot.getString("status"))) {
                            return false;
                        }

                        transaction.set(rentalDoc,rental);
                        transaction.update(unitDoc,"status","DISEWA");
                        transaction.set(customerDoc,customerData);

                        return true;

                    }).addOnSuccessListener(ok -> {
                        if(!Boolean.TRUE.equals(ok)) {
                            toast("Unit sudah tidak tersedia.");
                            navigate("Sewa");
                            return;
                        }

                        toast("Penyewaan dimulai. Estimasi "+rupiah(total));
                        navigate("Home");

                    }).addOnFailureListener(e ->
                        toast("Gagal menyimpan sewa: "+e.getLocalizedMessage())
                    );

                } catch(NumberFormatException e) {
                    toast("Durasi harus berupa angka.");
                }

            }).show();
    }

    void returnPage() {
        heading(
            "Pengembalian",
            "Selesaikan penyewaan yang masih aktif"
        );

        rentalsRef.whereEqualTo("status","AKTIF")
            .get()
            .addOnSuccessListener(snapshot -> {

                if(snapshot.isEmpty()) {
                    body.addView(txt(
                        "Tidak ada penyewaan aktif saat ini.",
                        14,muted,false
                    ));
                    return;
                }

                for(DocumentSnapshot d:snapshot.getDocuments()) {
                    String id = d.getId();
                    String customer = d.getString("pelanggan");
                    String unit = d.getString("unitName");
                    String start = d.getString("mulai");

                    Long duration = d.getLong("durasi");
                    Long amount = d.getLong("total");

                    int dur = duration == null ? 0 : duration.intValue();
                    long total = amount == null ? 0 : amount;

                    LinearLayout box = column();
                    box.setPadding(16,15,16,15);
                    box.setBackground(shape(panel,16));

                    box.addView(txt(
                        customer == null ? "-" : customer,
                        16,white,true
                    ));

                    gap(box,5);

                    box.addView(txt(
                        unit+"  •  "+dur+" jam",
                        12,muted,false
                    ));

                    box.addView(txt(
                        "Mulai: "+start,
                        11,muted,false
                    ));

                    gap(box,8);

                    box.addView(txt(
                        "Tagihan: "+rupiah(total),
                        15,green,true
                    ));

                    gap(box,10);

                    TextView done = button(
                        "KONFIRMASI PENGEMBALIAN",
                        0xff147d62
                    );

                    box.addView(done,lp(-1,46));

                    done.setOnClickListener(v ->
                        new AlertDialog.Builder(this)
                            .setMessage(
                                "Selesaikan penyewaan "+customer+"?"
                            )
                            .setNegativeButton("Batal",null)
                            .setPositiveButton("Ya, selesai",
                                (dialog,w) -> finishRental(id))
                            .show()
                    );

                    LinearLayout.LayoutParams p = lp(-1,-2);
                    p.bottomMargin = 12;
                    body.addView(box,p);
                }

            }).addOnFailureListener(e ->
                toast(e.getLocalizedMessage())
            );
    }

    void finishRental(String id) {
        DocumentReference rentalDoc = rentalsRef.document(id);
        DocumentReference transactionDoc =
            transactionsRef.document(id);

        firestore.runTransaction(transaction -> {

            DocumentSnapshot rental =
                transaction.get(rentalDoc);

            if(!rental.exists()
                || !"AKTIF".equals(rental.getString("status"))) {
                return false;
            }

            String unitId = rental.getString("unitId");

            if(unitId == null || unitId.isEmpty()) {
                return false;
            }

            DocumentReference unitDoc = unitsRef.document(unitId);
            DocumentSnapshot unit = transaction.get(unitDoc);

            if(!unit.exists()) return false;

            String finished = now();

            Map<String,Object> update = new HashMap<>();
            update.put("status","SELESAI");
            update.put("selesai",finished);
            update.put("finishedAt",FieldValue.serverTimestamp());

            Map<String,Object> record = new HashMap<>();
            record.put("rentalId",id);
            record.put("unitId",unitId);
            record.put("unitName",rental.getString("unitName"));
            record.put("pelanggan",rental.getString("pelanggan"));
            record.put("durasi",rental.getLong("durasi"));
            record.put("tarif",rental.getLong("tarif"));
            record.put("total",rental.getLong("total"));
            record.put("mulai",rental.getString("mulai"));
            record.put("selesai",finished);
            record.put("status","SELESAI");
            record.put("finishedAt",FieldValue.serverTimestamp());

            transaction.update(rentalDoc,update);
            transaction.update(unitDoc,"status","TERSEDIA");
            transaction.set(transactionDoc,record);

            return true;

        }).addOnSuccessListener(ok -> {
            if(!Boolean.TRUE.equals(ok)) {
                toast("Penyewaan tidak ditemukan atau sudah selesai.");
                navigate("Kembali");
                return;
            }

            toast("Pengembalian berhasil dicatat.");
            navigate("Kembali");

        }).addOnFailureListener(e ->
            toast("Gagal memproses pengembalian: "
                + e.getLocalizedMessage())
        );
    }

    void historyPage() {
        heading(
            "Riwayat Transaksi",
            "Daftar penyewaan yang sudah selesai"
        );

        transactionsRef.orderBy(
            "finishedAt",Query.Direction.DESCENDING
        ).get().addOnSuccessListener(snapshot -> {

            if(snapshot.isEmpty()) {
                body.addView(txt(
                    "Belum ada transaksi selesai.",
                    14,muted,false
                ));
                return;
            }

            for(DocumentSnapshot d:snapshot.getDocuments()) {
                String customer = d.getString("pelanggan");
                String unit = d.getString("unitName");
                String start = d.getString("mulai");
                String finish = d.getString("selesai");

                Long duration = d.getLong("durasi");
                Long amount = d.getLong("total");

                int dur = duration == null ? 0 : duration.intValue();
                long total = amount == null ? 0 : amount;

                LinearLayout box = column();
                box.setPadding(15,14,15,14);
                box.setBackground(shape(panel,15));

                box.addView(txt(
                    "#"+d.getId().substring(
                        0,Math.min(8,d.getId().length())
                    )+"  "+customer,
                    15,white,true
                ));

                gap(box,5);

                box.addView(txt(
                    unit+"  •  "+dur+" jam",
                    12,muted,false
                ));

                box.addView(txt(
                    "Mulai: "+start,
                    10,muted,false
                ));

                box.addView(txt(
                    "Selesai: "+finish,
                    10,muted,false
                ));

                gap(box,7);

                box.addView(txt(
                    rupiah(total),
                    17,green,true
                ));

                LinearLayout.LayoutParams p = lp(-1,-2);
                p.bottomMargin = 10;
                body.addView(box,p);
            }

        }).addOnFailureListener(e ->
            toast("Gagal memuat riwayat: "+e.getLocalizedMessage())
        );
    }

    String now() {
        return new SimpleDateFormat(
            "dd-MM-yyyy HH:mm",
            Locale.getDefault()
        ).format(new Date());
    }

    String rupiah(long n) {
        return "Rp "+String.format(
            Locale.getDefault(),
            "%,d",
            n
        ).replace(',', '.');
    }

    void toast(String s) {
        Toast.makeText(
            this,s,Toast.LENGTH_LONG
        ).show();
    }

    @Override
    public void onBackPressed() {
        if(!currentPage.equals("Home")) {
            navigate("Home");
        } else {
            new AlertDialog.Builder(this)
                .setMessage("Keluar dari SEWA PS?")
                .setNegativeButton("Batal",null)
                .setPositiveButton(
                    "Keluar",
                    (d,w) -> super.onBackPressed()
                ).show();
        }
    }
}
