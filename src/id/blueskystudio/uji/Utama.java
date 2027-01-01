package id.blueskystudio.uji;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class Utama extends Activity {
    private TextView hasil;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        int p = (int) (24 * getResources().getDisplayMetrics().density);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setPadding(p, p, p, p);
        l.addView(teks("Berhasil terpasang", 28));
        l.addView(teks("Blue Sky Studio, aplikasi uji 0.1\n" + Build.MANUFACTURER + " " + Build.MODEL
            + "\nAndroid " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")\n"
            + String.join(", ", Build.SUPPORTED_ABIS), 16));
        Button t = new Button(this);
        t.setText("Uji pilih berkas");
        t.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try { startActivityForResult(i, 1); } catch (ActivityNotFoundException e) { hasil.setText("Pemilih berkas tidak ada di HP ini."); }
        });
        l.addView(t);
        hasil = teks("", 16);
        l.addView(hasil);
        setContentView(l);
    }

    private TextView teks(String s, int sp) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 0, 0, 40);
        return t;
    }

    @Override protected void onActivityResult(int q, int r, Intent d) {
        super.onActivityResult(q, r, d);
        if (r != RESULT_OK || d == null || d.getData() == null) { hasil.setText("Tidak ada berkas yang dipilih."); return; }
        Uri u = d.getData();
        String nama = "(tanpa nama)";
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) nama = c.getString(0);
        } catch (RuntimeException e) { hasil.setText("Gagal membaca berkas: " + e.getMessage()); return; }
        hasil.setText("Pemilih berkas aman: " + nama);
    }
}
