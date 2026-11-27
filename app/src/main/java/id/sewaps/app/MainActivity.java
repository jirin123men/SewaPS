package id.sewaps.app;

import android.app.*;
import android.os.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.content.*;
import android.database.*;
import android.database.sqlite.*;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import android.text.InputType;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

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

    LinearLayout root, body, content;
    SQLiteDatabase db;
    String currentPage = "Dashboard";
    EditText emailInput, passwordInput;
    boolean registerMode = false;

    @Override
    public void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);
        db = new DBHelper(this).getWritableDatabase();
        seedUnits();

        if (getPreferences(0).getBoolean("offline", false)) {
            showDashboard();
        } else {
            showLogin();
        }
    }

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
        return new LinearLayout.LayoutParams(w, h);
    }

    void gap(LinearLayout l, int h) {
        View v = new View(this);
        l.addView(v, lp(1,h));
    }

    TextView button(String label, int color) {
        TextView b = txt(label, 14, white, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(14, 13, 14, 13);
        b.setBackground(shape(color, 14));
        return b;
    }

    EditText input(String hint, int type) {
        EditText e = new EditText(this);
        e.setSingleLine(true);
        e.setTextSize(14);
        e.setTextColor(white);
        e.setHintTextColor(muted);
        e.setHint(hint);
        e.setInputType(type);
        e.setPadding(15, 10, 15, 10);
        e.setBackground(shape(panel2, 12));
        return e;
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

        TextView logo = txt("🎮", 58, white, true);
        logo.setGravity(Gravity.CENTER);
        page.addView(logo);

        TextView title = txt("SEWA PS", 32, white, true);
        title.setGravity(Gravity.CENTER);
        page.addView(title);

        TextView sub = txt("ULTIMATE RENTAL MANAGEMENT", 11, cyan, true);
        sub.setGravity(Gravity.CENTER);
        page.addView(sub);
        gap(page,30);

        LinearLayout card = column();
        card.setPadding(22,22,22,22);
        card.setBackground(outline(panel, Color.rgb(48,65,100), 22));
        page.addView(card, lp(-1,-2));

        card.addView(txt("Selamat Datang",23,white,true));
        gap(card,5);
        card.addView(txt("Masuk untuk mengelola bisnis rental PlayStation.",13,muted,false));
        gap(card,22);

        card.addView(txt("EMAIL",11,cyan,true));
        emailInput = input("Alamat email", InputType.TYPE_CLASS_TEXT |
                InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        card.addView(emailInput, lp(-1,52));
        gap(card,14);

        card.addView(txt("PASSWORD",11,cyan,true));
        passwordInput = input("Minimal 6 karakter", InputType.TYPE_CLASS_TEXT |
                InputType.TYPE_TEXT_VARIATION_PASSWORD);
        card.addView(passwordInput, lp(-1,52));
        gap(card,18);

        TextView login = button(registerMode ? "BUAT AKUN" : "MASUK", 0xff315dff);
        card.addView(login, lp(-1,52));
        login.setOnClickListener(v -> auth());

        gap(card,10);
        TextView toggle = button(registerMode ? "KEMBALI KE LOGIN" : "DAFTAR AKUN", panel2);
        card.addView(toggle, lp(-1,48));
        toggle.setOnClickListener(v -> {
            registerMode = !registerMode;
            showLogin();
        });

        gap(card,10);
        TextView offline = button("MASUK MODE OFFLINE", 0xff173e48);
        card.addView(offline, lp(-1,48));
        offline.setOnClickListener(v -> {
            getPreferences(0).edit().putBoolean("offline",true).apply();
            showDashboard();
        });

        gap(page,22);
        page.addView(txt("SEWA PS  •  GAMING RENTAL SYSTEM",10,muted,true));
    }

    void auth() {
        String email = emailInput.getText().toString().trim();
        String pass = passwordInput.getText().toString();
        if (email.isEmpty() || pass.length() < 6) {
            toast("Isi email dan password minimal 6 karakter.");
            return;
        }
        try {
            FirebaseAuth a = FirebaseAuth.getInstance();
            if (registerMode) {
                a.createUserWithEmailAndPassword(email,pass)
                    .addOnCompleteListener(this, task -> {
                        if (task.isSuccessful()) showDashboard();
                        else toast(task.getException() == null ? "Pendaftaran gagal" :
                                task.getException().getLocalizedMessage());
                    });
            } else {
                a.signInWithEmailAndPassword(email,pass)
                    .addOnCompleteListener(this, task -> {
                        if (task.isSuccessful()) showDashboard();
                        else toast(task.getException() == null ? "Login gagal" :
                                task.getException().getLocalizedMessage());
                    });
            }
        } catch(Exception e) {
            toast("Firebase belum siap. Gunakan Mode Offline untuk mencoba aplikasi.");
        }
    }

    void showDashboard() {
        currentPage = "Dashboard";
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
        header.addView(brand, new LinearLayout.LayoutParams(0,-2,1));
        TextView status = txt("● SYSTEM ONLINE",10,green,true);
        header.addView(status);
        root.addView(header);

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        body = column();
        body.setPadding(18,8,18,22);
        scroll.addView(body);
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));

        LinearLayout nav = row();
        nav.setPadding(5,8,5,8);
        nav.setBackgroundColor(panel);
        String[] names = {"Home","Unit","Sewa","Kembali","Riwayat"};
        String[] icons = {"⌂","▣","＋","↩","▤"};
        for (int i=0;i<names.length;i++) {
            final String name = names[i];
            LinearLayout item = column();
            item.setGravity(Gravity.CENTER);
            TextView ic = txt(icons[i],20,currentPage.equals(name) ? cyan : muted,true);
            ic.setGravity(Gravity.CENTER);
            TextView label = txt(names[i],10,currentPage.equals(name) ? cyan : muted,true);
            label.setGravity(Gravity.CENTER);
            item.addView(ic);
            item.addView(label);
            nav.addView(item,new LinearLayout.LayoutParams(0,-2,1));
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

    void heading(String title, String sub) {
        body.addView(txt(title,24,white,true));
        gap(body,5);
        body.addView(txt(sub,12,muted,false));
        gap(body,18);
    }

    void card(LinearLayout parent, View child) {
        LinearLayout box = column();
        box.setPadding(16,15,16,15);
        box.setBackground(outline(panel,0xff293956,18));
        box.addView(child);
        parent.addView(box,lp(-1,-2));
    }

    int count(String sql) {
        Cursor c = db.rawQuery(sql,null);
        int n = c.moveToFirst() ? c.getInt(0) : 0;
        c.close();
        return n;
    }

    void dashboard() {
        heading("Dashboard", "Ringkasan operasional rental kamu");

        LinearLayout hero = column();
        hero.setPadding(20,20,20,20);
        hero.setBackground(new GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                new int[]{0xff253b80,0xff6339a8}));
        TextView small = txt("WELCOME TO YOUR GAMING BUSINESS",10,0xffd9e5ff,true);
        hero.addView(small);
        gap(hero,8);
        hero.addView(txt("Main lebih mudah.\nRental lebih terkontrol.",23,white,true));
        gap(hero,8);
        hero.addView(txt("Kelola unit, pelanggan, dan transaksi dari satu aplikasi.",12,0xffe0e7ff,false));
        body.addView(hero,lp(-1,-2));
        gap(body,18);

        int total = count("SELECT COUNT(*) FROM units");
        int ready = count("SELECT COUNT(*) FROM units WHERE status='TERSEDIA'");
        int active = count("SELECT COUNT(*) FROM rentals WHERE status='AKTIF'");
        int income = count("SELECT COALESCE(SUM(total),0) FROM rentals WHERE status='SELESAI'");

        LinearLayout stats = row();
        stats.addView(stat("TOTAL UNIT",String.valueOf(total),cyan),new LinearLayout.LayoutParams(0,-2,1));
        stats.addView(stat("TERSEDIA",String.valueOf(ready),green),new LinearLayout.LayoutParams(0,-2,1));
        stats.addView(stat("DISEWA",String.valueOf(active),purple),new LinearLayout.LayoutParams(0,-2,1));
        body.addView(stats);
        gap(body,12);

        LinearLayout incomeCard = column();
        incomeCard.addView(txt("TOTAL PENDAPATAN TERCATAT",11,muted,true));
        gap(incomeCard,7);
        incomeCard.addView(txt(rupiah(income),25,green,true));
        card(body,incomeCard);
        gap(body,20);

        body.addView(txt("QUICK ACCESS",13,cyan,true));
        gap(body,10);
        quick("▣","Kelola Unit","Tambah dan atur konsol PlayStation",() -> navigate("Unit"));
        quick("＋","Mulai Penyewaan","Catat pelanggan dan durasi sewa",() -> navigate("Sewa"));
        quick("↩","Pengembalian","Selesaikan transaksi yang aktif",() -> navigate("Kembali"));
        quick("▤","Riwayat Transaksi","Lihat transaksi yang sudah selesai",() -> navigate("Riwayat"));
    }

    LinearLayout stat(String label,String value,int color) {
        LinearLayout box = column();
        box.setPadding(12,14,8,14);
        box.setBackground(outline(panel,color,15));
        box.addView(txt(label,9,muted,true));
        gap(box,8);
        box.addView(txt(value,24,color,true));
        return box;
    }

    void quick(String icon,String title,String desc,Runnable action) {
        LinearLayout r = row();
        r.setPadding(15,13,15,13);
        r.setBackground(shape(panel,15));
        TextView i = txt(icon,25,cyan,true);
        r.addView(i,lp(42,-2));
        LinearLayout texts = column();
        texts.addView(txt(title,14,white,true));
        texts.addView(txt(desc,11,muted,false));
        r.addView(texts,new LinearLayout.LayoutParams(0,-2,1));
        r.addView(txt("›",25,cyan,true));
        LinearLayout.LayoutParams p = lp(-1,-2);
        p.bottomMargin = 9;
        body.addView(r,p);
        r.setOnClickListener(v -> action.run());
    }

    void unitsPage() {
        heading("Unit PlayStation","Daftar konsol dan status ketersediaan");
        TextView add = button("+ TAMBAH UNIT",0xff315dff);
        body.addView(add,lp(-1,49));
        add.setOnClickListener(v -> addUnitDialog());
        gap(body,14);

        Cursor c = db.rawQuery("SELECT id,nama,tipe,tarif,status FROM units ORDER BY id DESC",null);
        while(c.moveToNext()) {
            final int id = c.getInt(0);
            String nama=c.getString(1), tipe=c.getString(2), status=c.getString(4);
            int tarif=c.getInt(3);
            LinearLayout box = column();
            box.setPadding(15,14,15,14);
            box.setBackground(shape(panel,16));
            LinearLayout r = row();
            r.addView(txt("🎮",25,cyan,true),lp(42,-2));
            LinearLayout info = column();
            info.addView(txt(nama,15,white,true));
            info.addView(txt(tipe+"  •  "+rupiah(tarif)+"/jam",11,muted,false));
            r.addView(info,new LinearLayout.LayoutParams(0,-2,1));
            r.addView(txt(status,10,status.equals("TERSEDIA")?green:0xffffb45c,true));
            box.addView(r);
            TextView del = txt("Hapus unit",11,0xffff7777,true);
            del.setGravity(Gravity.RIGHT);
            LinearLayout.LayoutParams dp=lp(-1,-2);
            dp.topMargin=10;
            box.addView(del,dp);
            del.setOnClickListener(v -> new AlertDialog.Builder(this)
                .setMessage("Hapus unit "+nama+"?")
                .setNegativeButton("Batal",null)
                .setPositiveButton("Hapus",(d,w)->{
                    db.delete("units","id=?",new String[]{String.valueOf(id)});
                    navigate("Unit");
                }).show());
            LinearLayout.LayoutParams p=lp(-1,-2);
            p.bottomMargin=10;
            body.addView(box,p);
        }
        c.close();
    }

    void addUnitDialog() {
        LinearLayout form=column();
        form.setPadding(20,5,20,5);
        EditText nama=input("Nama unit, contoh PS5 Ruang 1",1);
        EditText tipe=input("Tipe: PS3 / PS4 / PS5",1);
        EditText tarif=input("Tarif per jam (angka)",2);
        form.addView(nama,lp(-1,50)); gap(form,8);
        form.addView(tipe,lp(-1,50)); gap(form,8);
        form.addView(tarif,lp(-1,50));
        new AlertDialog.Builder(this).setTitle("Tambah Unit").setView(form)
            .setNegativeButton("Batal",null)
            .setPositiveButton("Simpan",(d,w)->{
                if(nama.getText().length()==0 || tipe.getText().length()==0 ||
                   tarif.getText().length()==0) { toast("Lengkapi data unit."); return; }
                ContentValues v=new ContentValues();
                v.put("nama",nama.getText().toString().trim());
                v.put("tipe",tipe.getText().toString().trim().toUpperCase());
                v.put("tarif",Integer.parseInt(tarif.getText().toString()));
                v.put("status","TERSEDIA");
                db.insert("units",null,v);
                navigate("Unit");
                toast("Unit berhasil ditambahkan.");
            }).show();
    }

    void rentPage() {
        heading("Mulai Penyewaan","Pilih unit yang tersedia untuk pelanggan");
        Cursor c=db.rawQuery("SELECT id,nama,tipe,tarif FROM units WHERE status='TERSEDIA'",null);
        if(c.getCount()==0) {
            c.close();
            body.addView(txt("Belum ada unit tersedia. Tambahkan unit terlebih dahulu.",14,muted,false));
            return;
        }
        while(c.moveToNext()) {
            final int id=c.getInt(0), tarif=c.getInt(3);
            final String nama=c.getString(1), tipe=c.getString(2);
            LinearLayout box=column();
            box.setPadding(16,16,16,16);
            box.setBackground(shape(panel,16));
            box.addView(txt("🎮 "+nama,17,white,true));
            gap(box,5);
            box.addView(txt(tipe+"  •  "+rupiah(tarif)+"/jam",12,muted,false));
            gap(box,12);
            TextView choose=button("SEWA UNIT INI",0xff315dff);
            box.addView(choose,lp(-1,45));
            choose.setOnClickListener(v -> rentalDialog(id,nama,tarif));
            LinearLayout.LayoutParams p=lp(-1,-2); p.bottomMargin=12;
            body.addView(box,p);
        }
        c.close();
    }

    void rentalDialog(int unitId,String unit,int tarif) {
        LinearLayout form=column();
        form.setPadding(18,4,18,4);
        EditText customer=input("Nama pelanggan",1);
        EditText hours=input("Durasi sewa (jam)",2);
        form.addView(txt("UNIT: "+unit,13,cyan,true));
        gap(form,10); form.addView(customer,lp(-1,50));
        gap(form,8); form.addView(hours,lp(-1,50));
        new AlertDialog.Builder(this).setTitle("Form Penyewaan").setView(form)
            .setNegativeButton("Batal",null)
            .setPositiveButton("Mulai Sewa",(d,w)->{
                String n=customer.getText().toString().trim();
                String h=hours.getText().toString().trim();
                if(n.isEmpty()||h.isEmpty()||Integer.parseInt(h)<=0) {
                    toast("Nama dan durasi wajib diisi."); return;
                }
                int dur=Integer.parseInt(h);
                ContentValues v=new ContentValues();
                v.put("unit_id",unitId); v.put("pelanggan",n);
                v.put("durasi",dur); v.put("tarif",tarif);
                v.put("total",dur*tarif); v.put("mulai",now());
                v.put("status","AKTIF");
                long result=db.insert("rentals",null,v);
                if(result!=-1) {
                    ContentValues u=new ContentValues(); u.put("status","DISEWA");
                    db.update("units",u,"id=?",new String[]{String.valueOf(unitId)});
                    toast("Penyewaan dimulai. Estimasi "+rupiah(dur*tarif));
                    navigate("Home");
                } else toast("Gagal menyimpan penyewaan.");
            }).show();
    }

    void returnPage() {
        heading("Pengembalian","Selesaikan penyewaan yang masih aktif");
        Cursor c=db.rawQuery("SELECT r.id,r.pelanggan,u.nama,r.durasi,r.total,r.mulai " +
            "FROM rentals r JOIN units u ON u.id=r.unit_id WHERE r.status='AKTIF' ORDER BY r.id DESC",null);
        if(c.getCount()==0) {
            c.close();
            body.addView(txt("Tidak ada penyewaan aktif saat ini.",14,muted,false));
            return;
        }
        while(c.moveToNext()) {
            final int id=c.getInt(0);
            String customer=c.getString(1),unit=c.getString(2),start=c.getString(5);
            int dur=c.getInt(3),total=c.getInt(4);
            LinearLayout box=column();
            box.setPadding(16,15,16,15);
            box.setBackground(shape(panel,16));
            box.addView(txt(customer,16,white,true));
            gap(box,5);
            box.addView(txt(unit+"  •  "+dur+" jam",12,muted,false));
            box.addView(txt("Mulai: "+start,11,muted,false));
            gap(box,8);
            box.addView(txt("Tagihan: "+rupiah(total),15,green,true));
            gap(box,10);
            TextView done=button("KONFIRMASI PENGEMBALIAN",0xff147d62);
            box.addView(done,lp(-1,46));
            done.setOnClickListener(v -> new AlertDialog.Builder(this)
                .setMessage("Selesaikan penyewaan "+customer+"?")
                .setNegativeButton("Batal",null)
                .setPositiveButton("Ya, selesai",(d,w)->finishRental(id))
                .show());
            LinearLayout.LayoutParams p=lp(-1,-2);p.bottomMargin=12;
            body.addView(box,p);
        }
        c.close();
    }

    void finishRental(int id) {
        Cursor c=db.rawQuery("SELECT unit_id FROM rentals WHERE id=?",new String[]{String.valueOf(id)});
        if(!c.moveToFirst()){c.close();return;}
        int unitId=c.getInt(0); c.close();
        ContentValues r=new ContentValues();
        r.put("status","SELESAI"); r.put("selesai",now());
        db.update("rentals",r,"id=?",new String[]{String.valueOf(id)});
        ContentValues u=new ContentValues();u.put("status","TERSEDIA");
        db.update("units",u,"id=?",new String[]{String.valueOf(unitId)});
        toast("Pengembalian berhasil dicatat.");
        navigate("Kembali");
    }

    void historyPage() {
        heading("Riwayat Transaksi","Daftar penyewaan yang sudah selesai");
        Cursor c=db.rawQuery("SELECT r.id,r.pelanggan,u.nama,r.durasi,r.total,r.mulai,r.selesai " +
            "FROM rentals r JOIN units u ON u.id=r.unit_id WHERE r.status='SELESAI' ORDER BY r.id DESC",null);
        if(c.getCount()==0) {
            c.close();
            body.addView(txt("Belum ada transaksi selesai.",14,muted,false));
            return;
        }
        while(c.moveToNext()) {
            LinearLayout box=column();
            box.setPadding(15,14,15,14);
            box.setBackground(shape(panel,15));
            box.addView(txt("#"+c.getInt(0)+"  "+c.getString(1),15,white,true));
            gap(box,5);
            box.addView(txt(c.getString(2)+"  •  "+c.getInt(3)+" jam",12,muted,false));
            box.addView(txt("Mulai: "+c.getString(5),10,muted,false));
            box.addView(txt("Selesai: "+c.getString(6),10,muted,false));
            gap(box,7);
            box.addView(txt(rupiah(c.getInt(4)),17,green,true));
            LinearLayout.LayoutParams p=lp(-1,-2);p.bottomMargin=10;
            body.addView(box,p);
        }
        c.close();
    }

    String now() {
        return new SimpleDateFormat("dd-MM-yyyy HH:mm",Locale.getDefault()).format(new Date());
    }

    String rupiah(int n) {
        return "Rp " + String.format(Locale.getDefault(), "%,d", n).replace(',', '.');
    }

    void seedUnits() {
        if(count("SELECT COUNT(*) FROM units")>0)return;
        String[][] data={{"PS3 Ruang 1","PS3","5000"},
                         {"PS4 Ruang 2","PS4","10000"},
                         {"PS5 Ruang VIP","PS5","15000"}};
        for(String[] x:data) {
            ContentValues v=new ContentValues();
            v.put("nama",x[0]);v.put("tipe",x[1]);
            v.put("tarif",Integer.parseInt(x[2]));v.put("status","TERSEDIA");
            db.insert("units",null,v);
        }
    }

    void toast(String s) {
        Toast.makeText(this,s,Toast.LENGTH_LONG).show();
    }

    @Override
    public void onBackPressed() {
        if(!currentPage.equals("Dashboard")) navigate("Home");
        else new AlertDialog.Builder(this).setMessage("Keluar dari SEWA PS?")
            .setNegativeButton("Batal",null)
            .setPositiveButton("Keluar",(d,w)->super.onBackPressed()).show();
    }

    class DBHelper extends SQLiteOpenHelper {
        DBHelper(Context c) { super(c,"sewaps_local.db",null,1); }
        public void onCreate(SQLiteDatabase d) {
            d.execSQL("CREATE TABLE units(id INTEGER PRIMARY KEY AUTOINCREMENT,"+
                "nama TEXT NOT NULL,tipe TEXT NOT NULL,tarif INTEGER NOT NULL,"+
                "status TEXT NOT NULL)");
            d.execSQL("CREATE TABLE rentals(id INTEGER PRIMARY KEY AUTOINCREMENT,"+
                "unit_id INTEGER NOT NULL,pelanggan TEXT NOT NULL,durasi INTEGER,"+
                "tarif INTEGER,total INTEGER,mulai TEXT,selesai TEXT,status TEXT)");
        }
        public void onUpgrade(SQLiteDatabase d,int oldV,int newV) {}
    }
}
