// Proceso de la app de Windows. Solo conserva botones que la vista de accesibilidad ya identificó.
// El centro sirve para verificar el control. Nunca se inyecta un clic de ratón por coordenadas.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows;
using System.Windows.Automation;
using System.Web.Script.Serialization;

class ManosWindows {
    public class Boton {
        public int id { get; set; }
        public int x { get; set; }
        public int y { get; set; }
        public string name { get; set; }
    }
    public class Orden {
        public string op { get; set; }
        public string token { get; set; }
        public string title { get; set; }
        public int id { get; set; }
        public int pid { get; set; }
        public long hwnd { get; set; }
        public Boton[] buttons { get; set; }
    }
    class Ref {
        public AutomationElement el;
        public Orden vista;
        public Boton boton;
        public DateTime fecha;
    }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flag);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder title, int max);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    static bool Activa(Orden v) {
        // GA_ROOT sube de un control hijo al formulario, nunca al dueño de un diálogo.
        var h = GetAncestor(GetForegroundWindow(), 2);
        if (h == IntPtr.Zero) return false;
        int pid;
        var title = new StringBuilder(1024);
        GetWindowThreadProcessId(h, out pid);
        GetWindowText(h, title, title.Capacity);
        return h.ToInt64() == v.hwnd && pid == v.pid && v.title == title.ToString();
    }
    static AutomationElement Control(Orden v, Boton b) {
        var el = AutomationElement.FromPoint(new Point(b.x, b.y));
        if (el == null) return null;
        var info = el.Current;
        if (info.ProcessId != v.pid || info.ControlType != ControlType.Button ||
            info.IsPassword || info.IsOffscreen || !info.IsEnabled || info.Name != b.name ||
            !info.BoundingRectangle.Contains(b.x, b.y)) return null;
        var button = el;
        var walker = TreeWalker.RawViewWalker;
        for (int n = 0; n < 32 && el != null; ++n) {
            int handle = el.Current.NativeWindowHandle;
            if (handle != 0 && handle == v.hwnd) return button;
            el = walker.GetParent(el);
        }
        return null;
    }
    static readonly Dictionary<string,Ref> refs = new Dictionary<string,Ref>();
    static string Ejecutar(Orden q) {
        if (q.op == "leer") {
            if (refs.Count >= 72) refs.Clear();
            var ids = new List<int>();
            foreach (var b in q.buttons) {
                if (!Activa(q)) break;
                try {
                    var el = Control(q,b);
                    if (el == null) continue;
                    object pattern;
                    if (!el.TryGetCurrentPattern(InvokePattern.Pattern, out pattern)) continue;
                    refs[q.token + ":" + b.id] = new Ref { el=el, vista=q, boton=b, fecha=DateTime.UtcNow };
                    ids.Add(b.id);
                } catch (Exception) { /* Un proveedor puede no admitir el patrón. */ }
            }
            return String.Join(",", ids);
        }
        string key = q.token + ":" + q.id;
        Ref r;
        if (q.op != "pulsar" || !refs.TryGetValue(key, out r)) return "error";
        refs.Remove(key);
        if ((DateTime.UtcNow-r.fecha).TotalSeconds > 15 || !Activa(r.vista)) return "error";
        var current = Control(r.vista, r.boton);
        if (current == null || !Automation.Compare(r.el, current)) return "error";
        var invoke = (InvokePattern)current.GetCurrentPattern(InvokePattern.Pattern);
        if (!Activa(r.vista)) return "error";
        invoke.Invoke();
        return "ok";
    }
    [MTAThread]
    static void Main() {
        SetProcessDPIAware();
        Console.InputEncoding = new UTF8Encoding(false);
        var json = new JavaScriptSerializer();
        string line;
        while ((line = Console.ReadLine()) != null) {
            try { Console.WriteLine(Ejecutar(json.Deserialize<Orden>(line))); }
            catch (Exception) { Console.WriteLine("error"); }
        }
    }
}
