var Modal=Function.extend(Object, function () {
	var _=this(Modal);
	Modal=_[Modal];

	function Modal(title, minimumWidth, onFocus, onClose, onReset) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_title=title;
		$this.m_minimumWidth=minimumWidth;
		$this.m_onFocus=onFocus;
		$this.m_onClose=onClose;
		$this.m_onReset=onReset;
		$this.m_root=null;
		$this.m_direction=null;
		$this.m_maximized=false;
		$this.m_left=0;
		$this.m_top=0;
		$this.m_width=0;
		$this.m_height=0;
		$this.m_move=(event) => $this.Move(event);
		$this.m_up=() => $this.Stop();
	}

	_['public'].Mount=function (host) {
		let $this=_(this);
		if (null===document.getElementById('ca-modal-style')) {
			let style=document.createElement('style');
			style.id='ca-modal-style';
			style.textContent=String.raw`
.ca-window{position:fixed;pointer-events:auto;overflow:hidden;border:1px solid #263248;border-radius:11px;background:#090e19;box-shadow:0 20px 60px #0009;color:#e5e7eb;font:14px system-ui,sans-serif}
.ca-window *{box-sizing:border-box}
.ca-window .ca-modal{position:relative;display:flex;flex-direction:column;width:100%;height:100%}
.ca-window .ca-modal-body{flex:1;min-height:0;min-width:0;overflow:hidden}
.ca-window [data-modal-header]{height:32px;flex:none;display:flex;align-items:center;justify-content:space-between;background:#101828;border-bottom:1px solid #263248;cursor:move;user-select:none}
.ca-window [data-modal-header] span{padding:0 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ca-window [data-modal-header]>div{display:flex;height:100%}
.ca-window [data-modal-header] button{height:100%;padding:0 12px;border:0;border-radius:0;background:transparent;color:#dbe4f4;cursor:pointer}
.ca-window [data-modal-header] button:hover{background:#344563}
.ca-window [data-modal-resize]{position:absolute;z-index:40}
.ca-window [data-modal-resize="n"]{top:0;left:8px;right:8px;height:5px;cursor:ns-resize}
.ca-window [data-modal-resize="s"]{bottom:0;left:8px;right:8px;height:5px;cursor:ns-resize}
.ca-window [data-modal-resize="e"]{right:0;top:8px;bottom:8px;width:5px;cursor:ew-resize}
.ca-window [data-modal-resize="w"]{left:0;top:8px;bottom:8px;width:5px;cursor:ew-resize}
.ca-window [data-modal-resize="ne"]{right:0;top:0;width:9px;height:9px;cursor:nesw-resize}
.ca-window [data-modal-resize="nw"]{left:0;top:0;width:9px;height:9px;cursor:nwse-resize}
.ca-window [data-modal-resize="se"]{right:0;bottom:0;width:9px;height:9px;cursor:nwse-resize}
.ca-window [data-modal-resize="sw"]{left:0;bottom:0;width:9px;height:9px;cursor:nesw-resize}
.ca-window.ca-maximized{border-radius:0}
.ca-window.ca-maximized [data-modal-resize]{display:none}`;
			document.head.appendChild(style);
		}
		let root=document.createElement('div');
		root.className='ca-window';
		root.innerHTML='<div class="ca-modal"><div data-modal-header><span data-role="title"></span><div><button data-control="reset" type="button" title="Minimize / Reset">−</button><button data-control="maximize" type="button" title="Maximize">□</button><button data-control="close" type="button" title="Close">×</button></div></div><div class="ca-modal-body"></div><div data-modal-resize="n"></div><div data-modal-resize="s"></div><div data-modal-resize="e"></div><div data-modal-resize="w"></div><div data-modal-resize="ne"></div><div data-modal-resize="nw"></div><div data-modal-resize="se"></div><div data-modal-resize="sw"></div></div>';
		root.querySelector('[data-role="title"]').textContent=$this.m_title;
		root.onclick=(event) => {
			$this.m_onFocus();
			let control=event.target.closest('[data-control]')?.dataset.control;
			if (control==='close') {
				$this.m_onClose();
			}
			else if (control==='maximize') {
				this.ToggleMaximize();
			}
			else if (control==='reset') {
				if (true===$this.m_maximized) {
					this.ToggleMaximize();
				}
				$this.m_onReset();
			}
		};
		root.onpointerdown=(event) => $this.Begin(event);
		root.ondblclick=(event) => {
			if (null!=event.target.closest('[data-modal-header]')) {
				if (null==event.target.closest('button')) {
					this.ToggleMaximize();
				}
			}
		};
		host.appendChild(root);
		$this.m_root=root;
		return root.querySelector('.ca-modal-body');
	};

	_['public'].AddHeaderButton=function (text, onClick) {
		let button=document.createElement('button');
		button.type='button';
		button.textContent=text;
		button.onclick=onClick;
		((_(this).m_root).querySelector('[data-modal-header]>div')).prepend(button);
	};

	_['public'].SetBounds=function (left, top, width, height) {
		let $this=_(this);
		$this.m_left=Math.round(left);
		$this.m_top=Math.round(top);
		$this.m_width=Math.max($this.m_minimumWidth, Math.round(width));
		$this.m_height=Math.max(272, Math.round(height));
		let style=$this.m_root.style;
		style.left=$this.m_left+'px';
		style.top=$this.m_top+'px';
		style.width=$this.m_width+'px';
		style.height=$this.m_height+'px';
	};

	_['public'].SetZIndex=function (value) {
		_(this).m_root.style.zIndex=String(value);
	};

	_['public'].ToggleMaximize=function () {
		let $this=_(this);
		if (true===$this.m_maximized) {
			$this.m_maximized=false;
			$this.m_root.classList.remove('ca-maximized');
			this.SetBounds($this.m_previousLeft, $this.m_previousTop, $this.m_previousWidth, $this.m_previousHeight);
			return;
		}
		$this.m_previousLeft=$this.m_left;
		$this.m_previousTop=$this.m_top;
		$this.m_previousWidth=$this.m_width;
		$this.m_previousHeight=$this.m_height;
		$this.m_maximized=true;
		$this.m_root.classList.add('ca-maximized');
		this.SetBounds(0, 0, window.innerWidth, window.innerHeight);
	};

	_['protected'].Begin=function (event) {
		let $this=_(this);
		$this.m_onFocus();
		if ((event.button!==0)||(true===$this.m_maximized)) {
			return;
		}
		let handle=event.target.closest('[data-modal-resize]');
		let header=event.target.closest('[data-modal-header]');
		if (null==handle) {
			if (null==header) {
				return;
			}
			if (null!=event.target.closest('button')) {
				return;
			}
		}
		$this.m_direction=null!=handle?handle.dataset.modalResize:'move';
		$this.m_startX=event.clientX;
		$this.m_startY=event.clientY;
		$this.m_startLeft=$this.m_left;
		$this.m_startTop=$this.m_top;
		$this.m_startWidth=$this.m_width;
		$this.m_startHeight=$this.m_height;
		window.addEventListener('pointermove', $this.m_move);
		window.addEventListener('pointerup', $this.m_up);
		window.addEventListener('blur', $this.m_up);
		event.preventDefault();
	};

	_['protected'].Move=function (event) {
		let $this=_(this);
		if (null===$this.m_direction) {
			return;
		}
		if (0===(event.buttons&1)) {
			$this.Stop();
			return;
		}
		let dx=event.clientX-$this.m_startX;
		let dy=event.clientY-$this.m_startY;
		let left=$this.m_startLeft;
		let top=$this.m_startTop;
		let width=$this.m_startWidth;
		let height=$this.m_startHeight;
		let direction=$this.m_direction;
		if (direction==='move') {
			left+=dx;
			top+=dy;
		}
		else {
			if (true===direction.includes('e')) {
				width=Math.max($this.m_minimumWidth, width+dx);
			}
			if (true===direction.includes('s')) {
				height=Math.max(272, height+dy);
			}
			if (true===direction.includes('w')) {
				width=Math.max($this.m_minimumWidth, width-dx);
				left=$this.m_startLeft+$this.m_startWidth-width;
			}
			if (true===direction.includes('n')) {
				height=Math.max(272, height-dy);
				top=$this.m_startTop+$this.m_startHeight-height;
			}
		}
		this.SetBounds(left, top, width, height);
		event.preventDefault();
	};

	_['protected'].Stop=function () {
		let $this=_(this);
		$this.m_direction=null;
		window.removeEventListener('pointermove', $this.m_move);
		window.removeEventListener('pointerup', $this.m_up);
		window.removeEventListener('blur', $this.m_up);
	};

	_['public'].Dispose=function () {
		_(this).Stop();
		let root=_(this).m_root;
		if (null!=root) {
			root.onclick=root.onpointerdown=root.ondblclick=null;
			root.remove();
		}
		_(this).m_root=null;
	};

	_['protected'].m_title=null;
	_['protected'].m_minimumWidth=0;
	_['protected'].m_onFocus=null;
	_['protected'].m_onClose=null;
	_['protected'].m_onReset=null;
	_['protected'].m_root=null;
	_['protected'].m_direction=null;
	_['protected'].m_maximized=false;
	_['protected'].m_left=0;
	_['protected'].m_top=0;
	_['protected'].m_width=0;
	_['protected'].m_height=0;
	_['protected'].m_previousLeft=0;
	_['protected'].m_previousTop=0;
	_['protected'].m_previousWidth=0;
	_['protected'].m_previousHeight=0;
	_['protected'].m_startX=0;
	_['protected'].m_startY=0;
	_['protected'].m_startLeft=0;
	_['protected'].m_startTop=0;
	_['protected'].m_startWidth=0;
	_['protected'].m_startHeight=0;
	_['protected'].m_move=null;
	_['protected'].m_up=null;
});
