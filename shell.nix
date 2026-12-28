{ pkgs ? import <nixpkgs> {} }:
pkgs.mkShell {
  nativeBuildInputs = with pkgs; [ cargo rustc nodejs pkg-config wrapGAppsHook3 ];
  buildInputs = with pkgs; [
    webkitgtk_4_1 gtk3 librsvg libayatana-appindicator libxkbcommon
    openssl xdotool xorg.libX11 xorg.libXi xorg.libXtst
    gsettings-desktop-schemas
  ];

  GDK_BACKEND = "x11";
  WEBKIT_DISABLE_DMABUF_RENDERER = "1";

  shellHook = ''
    export XDG_DATA_DIRS="${pkgs.gsettings-desktop-schemas}/share/gsettings-schemas/${pkgs.gsettings-desktop-schemas.name}:${pkgs.gtk3}/share/gsettings-schemas/${pkgs.gtk3.name}:$XDG_DATA_DIRS"
  '';
}
