import './Function.extend.js';

var Resource=Function.extend(Promise, function () {
	var _=this(Resource);
	Resource=_[Resource];

	function Resource(name, url, readyMember) {
		if (name instanceof Function) {
			_['base'].call(this, name);
			return;
		}
		let resolve;
		let reject;
		_['base'].call(this, (done, fail) => {
			resolve=done;
			reject=fail;
		})(function () {
			let $this=_(this);
			$this.m_name=name;
			$this.m_url=url;
			$this.m_readyMember=readyMember;
			$this.m_resolve=resolve;
			$this.m_reject=reject;
		});
	}

	_['public'].GetName=function () {
		return _(this).m_name;
	};

	_['public'].GetSource=function () {
		return _(this).m_source;
	};

	_['public'].SetSource=function (source) {
		_(this).m_source=source;
	};

	_['public'].GetReadyMember=function () {
		return _(this).m_readyMember;
	};

	_['public'].Start=async function (check, replace) {
		let $this=_(this);
		$this.m_timeout=setTimeout(() => $this.Finish(new Error('External resource initialization timed out')), 15e3);
		try {
			let response=await fetch($this.m_url);
			if (false===response.ok) {
				throw new Error('Failed to fetch external module: '+$this.m_url+' (HTTP '+response.status+')');
			}
			$this.m_source=new Blob([await response.blob()], {type:'text/javascript'});
			if (true===$this.m_finished) {
				return;
			}
			$this.m_objectUrl=URL.createObjectURL($this.m_source);
			$this.Begin('script', check, true, true, $this.m_objectUrl, replace);
		}
		catch (error) {
			$this.Finish(error);
		}
	};

	_['protected'].Begin=function (tagName, loadHandler, check, append, sourceUrl, replace) {
		let $this=_(this);
		if ('undefined'===typeof document) {
			$this.Finish(new Error('External resources require a browser environment'));
			return null;
		}
		$this.m_loadHandler=loadHandler;
		$this.m_errorHandler=$this.HandleError.bind($this);
		$this.m_timeoutHandler=$this.HandleTimeout.bind($this);
		if (null===$this.m_timeout) {
			$this.m_timeout=setTimeout($this.m_timeoutHandler, 15e3);
		}
		if (true===check) {
			$this.m_interval=setInterval(loadHandler, 50);
			loadHandler();
		}
		if (true===$this.m_finished) {
			return null;
		}
		let id=$this.m_name+'-loader';
		$this.m_element=document.getElementById(id);
		if ((true===replace)&&(null!=$this.m_element)) {
			$this.m_element.remove();
			$this.m_element=null;
		}
		if (null!=$this.m_element) {
			$this.Watch();
			return $this.m_element;
		}
		$this.m_element=document.createElement(tagName);
		$this.m_created=true;
		$this.m_element.id=id;
		if ('async' in $this.m_element) {
			$this.m_element.async=true;
		}
		$this.Watch();
		$this.m_element.src=undefined===sourceUrl?$this.m_url:sourceUrl;
		if (true===append) {
			try {
				(document.head??document.body??document.documentElement).appendChild($this.m_element);
			}
			catch (error) {
				$this.Finish(error);
			}
		}
		return $this.m_element;
	};

	_['protected'].Watch=function () {
		let $this=_(this);
		$this.m_element.addEventListener('load', $this.m_loadHandler);
		$this.m_element.addEventListener('error', $this.m_errorHandler);
	};

	_['protected'].HandleError=function () {
		_(this).Finish(new Error('Failed to load external resource'));
	};

	_['protected'].HandleTimeout=function () {
		_(this).Finish(new Error('External resource initialization timed out'));
	};

	_['protected'].IsFinished=function () {
		return true===_(this).m_finished;
	};

	_['protected'].GetElement=function () {
		return _(this).m_element;
	};

	_['protected'].Finish=function (error, value) {
		let $this=_(this);
		if (true===$this.m_finished) {
			return;
		}
		$this.m_finished=true;
		clearInterval($this.m_interval);
		clearTimeout($this.m_timeout);
		if (null!==$this.m_objectUrl) {
			URL.revokeObjectURL($this.m_objectUrl);
			$this.m_objectUrl=null;
		}
		if (null!=$this.m_element) {
			$this.m_element.removeEventListener('load', $this.m_loadHandler);
			$this.m_element.removeEventListener('error', $this.m_errorHandler);
		}
		if (null!=error) {
			if ((true===$this.m_created)&&(null!=$this.m_element)) {
				$this.m_element.remove();
			}
			$this.m_reject(error);
		}
		else {
			$this.m_resolve(value);
		}
	};

	_['protected'].m_name=null;
	_['protected'].m_url=null;
	_['protected'].m_readyMember=null;
	_['protected'].m_resolve=null;
	_['protected'].m_reject=null;

	_['private'].m_element=null;
	_['private'].m_created=false;
	_['private'].m_finished=false;
	_['private'].m_interval=null;
	_['private'].m_timeout=null;
	_['private'].m_loadHandler=null;
	_['private'].m_errorHandler=null;
	_['private'].m_timeoutHandler=null;
	_['private'].m_source=null;
	_['private'].m_objectUrl=null;

	var Module=Function.extend(Resource, function () {
		var _=this(Module);
		Module=_[Module];

		function Module(name, url, readyMember, replace) {
			if (name instanceof Function) {
				_['base'].apply(this, arguments);
				return;
			}
			_['base'].apply(this, arguments)(function () {
				let $this=_(this);
				$this.m_previous=true===replace?globalThis[name]:undefined;
				if (url instanceof Blob) {
					this.SetSource(url);
					if (undefined!==Module.Default) {
						Module.Default.Register(this);
					}
					$this.Finish(null, null);
					return;
				}
				if (undefined===url) {
					$this.Finish(null, null);
					return;
				}
				this.Start(() => $this.Check(this), replace);
			});
		}

		_['public'].GetValue=function () {
			return _(this).m_value;
		};

		_['public'].IsLoaded=function () {
			return (this===Module.Default)||(undefined!==_(this).m_value);
		};

		_['public'].Register=function (resource) {
			let instances=_(this).m_instances;
			if (false===instances.includes(resource)) {
				instances.push(resource);
			}
		};

		_['public'].GetInstances=function () {
			return _(this).m_instances.slice();
		};

		_['public'].GetInstance=function (name) {
			return _(this).m_instances.findLast((entry) => entry.GetName()===name);
		};

		_['public'].AddSource=function (name, source) {
			return new Module(name, source);
		};

		_['public'].Remove=function (resource) {
			if (false===(resource instanceof Module)) {
				resource=this.GetInstance(resource);
			}
			let instances=_(this).m_instances;
			let index=instances.indexOf(resource);
			if (0<=index) {
				instances.splice(index, 1);
			}
		};

		_['public'].List=function () {
			return _(this).m_instances.map((entry) => entry.GetName());
		};

		_['public'].Read=async function (name) {
			let resource=name instanceof Module?name:this.GetInstance(name);
			if (undefined===resource) {
				throw new Error('Module source not found: '+name);
			}
			let source=resource.GetSource();
			if ((resource===Module.Default)&&(null===source)) {
				source=await (await fetch(import.meta.url)).blob();
				resource.SetSource(source);
			}
			return source.text();
		};

		_['protected'].Check=async function (instance) {
			let $this=_(this);
			if (true===$this.IsFinished()) {
				return;
			}
			let value=$this.m_resolved??globalThis[instance.GetName()];
			if ((null!=value)&&(value.then instanceof Function)) {
				if (value===$this.m_pending) {
					return;
				}
				$this.m_pending=value;
				try {
					$this.m_resolved=await value;
				}
				catch (error) {
					$this.Finish(error);
					return;
				}
				if ($this.m_pending===value) {
					$this.m_pending=null;
					await $this.Check(instance);
				}
				return;
			}
			if (value===$this.m_previous) {
				return;
			}
			let readyMember=instance.GetReadyMember();
			if ((null!=value)&&((undefined===readyMember)||(null!=value[readyMember]))) {
				if (value!==globalThis[instance.GetName()]) {
					globalThis[instance.GetName()]=value;
				}
				$this.m_value=value;
				Module.Default.Register(instance);
				$this.Finish(null, value);
			}
		};

		_['protected'].m_instances=null;
		_['protected'].m_pending=null;
		_['protected'].m_resolved=null;
		_['protected'].m_previous=undefined;
		_['protected'].m_value=undefined;

		Module.Default=new Module('Resource');
		_(Module.Default).m_instances=[Module.Default];
		_(Module.Default).m_value=Resource;
	});

	var Picture=Function.extend(Resource, function () {
		var _=this(Picture);
		Picture=_[Picture];

		function Picture(name) {
			if (name instanceof Function) {
				_['base'].apply(this, arguments);
				return;
			}
			_['base'].apply(this, arguments)(function () {
				this.Start();
			});
		}

		_['public'].Start=function () {
			let $this=_(this);
			let loadHandler=$this.Complete.bind($this);
			let element=$this.Begin('img', loadHandler, false, false);
			if ((null!=element)&&(true===element.complete)) {
				loadHandler();
			}
		};

		_['protected'].Complete=async function () {
			let $this=_(this);
			if (true===$this.IsFinished()) {
				return;
			}
			let element=$this.GetElement();
			try {
				if (undefined!==element.decode) {
					await element.decode();
				}
				if (0===element.naturalWidth) {
					throw new Error('Failed to decode external picture');
				}
			}
			catch (error) {
				$this.Finish(error);
				return;
			}
			$this.Finish(null, element);
		};

	});

	Resource.Module=Module;
	Resource.Picture=Picture;
});

export { Resource };
